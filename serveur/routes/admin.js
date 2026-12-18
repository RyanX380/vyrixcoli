/* ============================================================
   VyRixcoli — routes d'administration
   ------------------------------------------------------------
   Réservées aux comptes marqués est_admin = 1 (colonne ajoutée par
   migration dans db.js). Elles permettent de :

   - vérifier ou refuser un transitaire (statut du registre) ;
   - lire les messages du formulaire de contact ;
   - réinitialiser un mot de passe oublié (mot de passe temporaire).

   Aucun e-mail n'est envoyé : l'administrateur transmet le mot de
   passe temporaire lui-même (téléphone, WhatsApp…).
   ============================================================ */

'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');

const { un, tout, executer, transaction } = require('../db');
const sessions = require('../sessions');
const saisons = require('../saisons');
const { annonceDepuisLigne } = require('./annonces');

const router = express.Router();

const TOURS = 10;

function nouvelId(prefixe) {
    return prefixe + '_' + crypto.randomBytes(8).toString('hex');
}

/* ------------------------------------------------------------
   Porte d'entrée : session valide ET droit d'administration
   ------------------------------------------------------------ */
router.use((req, res, next) => {
    const s = sessions.lireSession(req);
    const u = s
        ? un('SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', s.user_id)
        : null;
    if (!u) return res.status(401).json({ erreur: 'Connectez-vous.' });
    if (!u.est_admin) {
        return res.status(403).json({ erreur: 'Accès réservé à l’administration.' });
    }
    req.admin = u;
    next();
});

/* ------------------------------------------------------------
   GET /api/admin/resume
   ------------------------------------------------------------ */
router.get('/admin/resume', (req, res) => {
    res.json({
        utilisateurs: un('SELECT COUNT(*) AS n FROM utilisateurs').n,
        transitairesEnAttente: un(
            "SELECT COUNT(*) AS n FROM transitaires WHERE statut_verification = 'en_attente'").n,
        transitairesVerifies: un(
            "SELECT COUNT(*) AS n FROM transitaires WHERE statut_verification = 'verifie'").n,
        messagesNonLus: un('SELECT COUNT(*) AS n FROM messages_contact WHERE lu = 0').n,
        dossiers: un('SELECT COUNT(*) AS n FROM dossiers').n
    });
});

/* ------------------------------------------------------------
   GET /api/admin/transitaires?statut=en_attente|verifie|refuse
   ------------------------------------------------------------ */
router.get('/admin/transitaires', (req, res) => {
    const statut = String(req.query.statut || '');
    const autorises = ['en_attente', 'verifie', 'refuse'];
    const filtre = autorises.includes(statut) ? statut : '';

    const sql =
        `SELECT u.id, u.nom, u.email, u.telephone, u.pays, u.cree_le,
                t.societe, t.registre, t.statut_verification,
                t.pays_couverts, t.modes, t.types_colis
           FROM utilisateurs u
           JOIN transitaires t ON t.user_id = u.id
          ${filtre ? 'WHERE t.statut_verification = ?' : ''}
          ORDER BY (t.statut_verification = 'en_attente') DESC, u.cree_le DESC`;

    const lignes = filtre ? tout(sql, filtre) : tout(sql);
    res.json({
        transitaires: lignes.map(l => ({
            id: l.id,
            nom: l.nom,
            email: l.email,
            telephone: l.telephone || '',
            pays: l.pays || '',
            creeLe: l.cree_le,
            societe: l.societe,
            registre: l.registre || '',
            statutVerification: l.statut_verification,
            paysCouverts: JSON.parse(l.pays_couverts || '[]'),
            modes: JSON.parse(l.modes || '[]'),
            typesColis: JSON.parse(l.types_colis || '[]')
        }))
    });
});

/* ------------------------------------------------------------
   POST /api/admin/transitaires/:id/verification
   Corps : { statut: 'verifie' | 'refuse' | 'en_attente' }
   ------------------------------------------------------------ */
router.post('/admin/transitaires/:id/verification', (req, res) => {
    const statut = String((req.body || {}).statut || '');
    if (!['verifie', 'refuse', 'en_attente'].includes(statut)) {
        return res.status(400).json({ erreur: 'Statut de vérification inconnu.' });
    }
    const t = un('SELECT * FROM transitaires WHERE user_id = ?', req.params.id);
    if (!t) return res.status(404).json({ erreur: 'Transitaire introuvable.' });

    executer('UPDATE transitaires SET statut_verification = ? WHERE user_id = ?',
        statut, req.params.id);

    const texte = statut === 'verifie'
        ? 'Votre profil transitaire a été vérifié : vous êtes maintenant visible par les clients.'
        : statut === 'refuse'
            ? 'Votre profil transitaire a été refusé. Contactez-nous pour connaître le motif.'
            : 'Votre profil transitaire repasse en attente de vérification.';
    executer(
        'INSERT INTO notifications (id, user_id, type, texte, lien) VALUES (?, ?, ?, ?, ?)',
        nouvelId('nt'), req.params.id, 'verification', texte, 'profil-transitaire.html'
    );

    res.json({ ok: true, statut });
});

/* ------------------------------------------------------------
   GET /api/admin/messages
   ------------------------------------------------------------ */
router.get('/admin/messages', (req, res) => {
    res.json({
        messages: tout(
            `SELECT id, nom, email, sujet, message, lu, cree_le
               FROM messages_contact
              ORDER BY lu ASC, cree_le DESC`
        )
    });
});

/* ------------------------------------------------------------
   POST /api/admin/messages/:id/lu
   ------------------------------------------------------------ */
router.post('/admin/messages/:id/lu', (req, res) => {
    const m = un('SELECT id FROM messages_contact WHERE id = ?', req.params.id);
    if (!m) return res.status(404).json({ erreur: 'Message introuvable.' });
    executer('UPDATE messages_contact SET lu = 1 WHERE id = ?', req.params.id);
    res.json({ ok: true });
});

/* ------------------------------------------------------------
   GET /api/admin/saison   /   POST /api/admin/saison
   Active ou coupe l'édition saisonnière sur tout le site.
   ------------------------------------------------------------ */
router.get('/admin/saison', (req, res) => {
    res.json({
        choix: saisons.choix(),
        valeurs: saisons.VALEURS.map(v => ({ id: v, libelle: saisons.LIBELLES[v] }))
    });
});

router.post('/admin/saison', (req, res) => {
    const choix = String((req.body || {}).choix || '');
    if (!saisons.enregistrer(choix)) {
        return res.status(400).json({ erreur: 'Choix de saison inconnu.' });
    }
    res.json({ ok: true, choix, message: 'Saison enregistrée.' });
});

/* ------------------------------------------------------------
   GET /api/admin/utilisateurs?q=...
   ------------------------------------------------------------ */
router.get('/admin/utilisateurs', (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 3) return res.json({ utilisateurs: [] });
    const like = '%' + q + '%';
    res.json({
        utilisateurs: tout(
            `SELECT id, nom, email, role, pays, est_admin, actif, cree_le
               FROM utilisateurs
              WHERE email LIKE ? OR nom LIKE ?
              ORDER BY cree_le DESC
              LIMIT 20`,
            like, like
        )
    });
});

/* ------------------------------------------------------------
   POST /api/admin/utilisateurs/:id/mot-de-passe
   Réinitialise le mot de passe et renvoie un mot de passe
   temporaire, affiché UNE SEULE FOIS à l'administrateur.
   ------------------------------------------------------------ */
router.post('/admin/utilisateurs/:id/mot-de-passe', async (req, res) => {
    const u = un('SELECT * FROM utilisateurs WHERE id = ?', req.params.id);
    if (!u) return res.status(404).json({ erreur: 'Utilisateur introuvable.' });

    /* 16 caractères, avec lettres et chiffres (règle du site). */
    const temporaire = 'Vy' + crypto.randomBytes(6).toString('hex') + '7';
    const hash = await bcrypt.hash(temporaire, TOURS);

    transaction(() => {
        executer('UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?', hash, u.id);
        executer('DELETE FROM sessions WHERE user_id = ?', u.id);
    });

    res.json({
        ok: true,
        motDePasse: temporaire,
        message: 'Mot de passe réinitialisé. Transmettez-le à ' + u.email +
            ' : il devra le changer après connexion.'
    });
});

/* ------------------------------------------------------------
   Annonces maritimes (première version : publiées par l'admin)
   ------------------------------------------------------------ */
router.get('/admin/annonces', (req, res) => {
    res.json({
        annonces: tout('SELECT * FROM annonces_maritimes ORDER BY cree_le DESC LIMIT 50')
            .map(annonceDepuisLigne)
    });
});

router.post('/admin/annonces', (req, res) => {
    const d = req.body || {};
    const societe = String(d.societe || '').trim().slice(0, 120);
    const port = String(d.port || '').toUpperCase().slice(0, 3);
    const type = String(d.type || 'arrivee');
    const navire = String(d.navire || '').trim().slice(0, 120);
    const message = String(d.message || '').trim().slice(0, 2000);
    const dateAnnonce = /^\d{4}-\d{2}-\d{2}$/.test(String(d.dateAnnonce || ''))
        ? d.dateAnnonce : null;

    if (!societe) return res.status(400).json({ erreur: 'Le nom de la société est requis.' });
    if (!message) return res.status(400).json({ erreur: 'Le message est requis.' });
    if (['arrivee', 'incident', 'disponibilite'].indexOf(type) === -1) {
        return res.status(400).json({ erreur: 'Type d\'annonce inconnu.' });
    }

    const id = nouvelId('an');
    executer(
        `INSERT INTO annonces_maritimes (id, societe, port, type, navire, message, date_annonce)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, societe, port, type, navire, message, dateAnnonce
    );
    res.status(201).json({
        annonce: annonceDepuisLigne(un('SELECT * FROM annonces_maritimes WHERE id = ?', id))
    });
});

router.delete('/admin/annonces/:id', (req, res) => {
    const a = un('SELECT id FROM annonces_maritimes WHERE id = ?', req.params.id);
    if (!a) return res.status(404).json({ erreur: 'Annonce introuvable.' });
    executer('DELETE FROM annonces_maritimes WHERE id = ?', req.params.id);
    res.json({ ok: true });
});

module.exports = router;
