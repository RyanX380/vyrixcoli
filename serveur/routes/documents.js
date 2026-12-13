/* ============================================================
   VyRixcoli — documents et notifications
   ------------------------------------------------------------
   POST   /api/dossiers/:id/documents    (multipart : le fichier)
   DELETE /api/documents/:id
   GET    /api/dossiers/:id/documents/:doc/telecharger

   GET    /api/notifications
   POST   /api/notifications/:id/lue
   POST   /api/notifications/tout-lues
   POST   /api/notifications               (création interne)
   ============================================================ */

'use strict';

const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { tout, un, executer } = require('../db');
const sessions = require('../sessions');
const { televerser, supprimerFichier, DOSSIER } = require('../fichiers');
const C = require('../convertir');

const router = express.Router();

router.use((req, res, next) => {
    const s = sessions.lireSession(req);
    const u = s
        ? un('SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', s.user_id)
        : null;
    if (!u) return res.status(401).json({ erreur: 'Connectez-vous.' });
    req.utilisateur = u;
    next();
});

function nouvelId(prefixe) {
    return prefixe + '_' + crypto.randomBytes(8).toString('hex');
}

/* Un dossier est-il accessible à cet utilisateur ? Même règle que
   pour les dossiers eux-mêmes. */
function dossierAccessible(req, id) {
    const d = un('SELECT * FROM dossiers WHERE id = ?', id);
    if (!d) return null;
    const u = req.utilisateur;
    const ok = (u.role === 'client' && d.client_id === u.id) ||
               (u.role === 'transitaire' && d.transitaire_id === u.id);
    return ok ? d : null;
}

/* ============================================================
   DOCUMENTS
   ============================================================ */

/* POST /api/dossiers/:id/documents — envoi d'un justificatif */
router.post('/dossiers/:id/documents', (req, res) => {
    const d = dossierAccessible(req, req.params.id);
    if (!d) return res.status(404).json({ erreur: 'Dossier introuvable.' });
    /* Seul le client depose les pieces : le transitaire reçoit, il
       n'ajoute pas de justificatif au dossier de son client. */
    if (d.client_id !== req.utilisateur.id) {
        return res.status(403).json({ erreur: 'Seul le client peut ajouter un document.' });
    }

    televerser.single('fichier')(req, res, function (err) {
        if (err) {
            return res.status(400).json({ erreur: err.message });
        }
        if (!req.file) {
            return res.status(400).json({ erreur: 'Aucun fichier reçu.' });
        }

        const id = nouvelId('doc');
        /* Six colonnes, six valeurs. Le nom d'origine sert à
           l'affichage ; c'est le nom de fichier généré qui est sur le
           disque (cf. fichiers.js). */
        executer(
            `INSERT INTO documents (id, dossier_id, nom, type, taille, chemin)
             VALUES (?, ?, ?, ?, ?, ?)`,
            id,
            d.id,
            req.file.originalname,
            req.body.type || '',
            req.file.size,
            path.relative(path.join(__dirname, '..'), req.file.path).replace(/\\/g, '/')
        );

        res.status(201).json({
            document: C.documentDepuisLigne(un('SELECT * FROM documents WHERE id = ?', id))
        });
    });
});

/* GET /api/dossiers/:id/documents/:docId/telecharger */
router.get('/dossiers/:id/documents/:docId/telecharger', (req, res) => {
    const d = dossierAccessible(req, req.params.id);
    if (!d) return res.status(404).json({ erreur: 'Dossier introuvable.' });

    const doc = un('SELECT * FROM documents WHERE id = ? AND dossier_id = ?',
        req.params.docId, d.id);
    if (!doc) return res.status(404).json({ erreur: 'Document introuvable.' });

    const complet = path.resolve(path.join(__dirname, '..'), doc.chemin);
    if (!complet.startsWith(path.resolve(DOSSIER))) {
        return res.status(500).json({ erreur: 'Chemin de fichier invalide.' });
    }
    if (!fs.existsSync(complet)) {
        return res.status(404).json({ erreur: 'Fichier absent du serveur.' });
    }
    res.download(complet, doc.nom);
});

/* DELETE /api/documents/:id — seul le client, et seulement tant que
   le dossier n'est pas parti chez un transitaire. */
router.delete('/documents/:id', (req, res) => {
    const doc = un('SELECT * FROM documents WHERE id = ?', req.params.id);
    if (!doc) return res.status(404).json({ erreur: 'Document introuvable.' });

    const d = dossierAccessible(req, doc.dossier_id);
    if (!d) return res.status(404).json({ erreur: 'Document introuvable.' });
    if (d.client_id !== req.utilisateur.id) {
        return res.status(403).json({ erreur: 'Seul le client peut retirer un document.' });
    }
    if (d.statut !== 'brouillon') {
        return res.status(400).json({ erreur: 'Dossier envoyé : les pièces sont gelées.' });
    }

    supprimerFichier(path.join(__dirname, '..', doc.chemin));
    executer('DELETE FROM documents WHERE id = ?', doc.id);
    res.json({ ok: true });
});

/* ============================================================
   NOTIFICATIONS
   ============================================================ */

function notificationDepuisLigne(r) {
    if (!r) return null;
    return {
        id: r.id,
        userId: r.user_id,
        type: r.type || '',
        texte: r.texte || '',
        lien: r.lien || '',
        lu: !!r.lu,
        creeLe: r.cree_le
    };
}

router.get('/notifications', (req, res) => {
    const lignes = tout(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY cree_le DESC LIMIT 50',
        req.utilisateur.id
    );
    res.json({ notifications: lignes.map(notificationDepuisLigne) });
});

router.post('/notifications/:id/lue', (req, res) => {
    executer('UPDATE notifications SET lu = 1 WHERE id = ? AND user_id = ?',
        req.params.id, req.utilisateur.id);
    res.json({ ok: true });
});

router.post('/notifications/tout-lues', (req, res) => {
    const r = executer('UPDATE notifications SET lu = 1 WHERE user_id = ? AND lu = 0',
        req.utilisateur.id);
    res.json({ ok: true, nombre: r.changes });
});

/* Création interne : c'est le serveur qui décide d'écrire dans la
   boîte de quelqu'un, jamais le client lui-même. */
function creerNotification(destinataireId, type, texte, lien) {
    const id = nouvelId('not');
    executer(
        'INSERT INTO notifications (id, user_id, type, texte, lien) VALUES (?, ?, ?, ?, ?)',
        id, destinataireId, type, texte || '', lien || ''
    );
    return id;
}

module.exports = { router, creerNotification };