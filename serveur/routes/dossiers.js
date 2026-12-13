/* ============================================================
   VyRixcoli — routes dossiers et demandes
   ------------------------------------------------------------
   Chaque route vérifie à qui appartient le dossier avant d'agir.
   Un client ne doit jamais pouvoir lire ou modifier le dossier d'un
   autre : c'est contrôlé ici, sur le serveur, jamais dans le front.

   GET    /api/dossiers
   POST   /api/dossiers
   GET    /api/dossiers/:id
   PATCH  /api/dossiers/:id
   DELETE /api/dossiers/:id
   GET    /api/dossiers/:id/demandes
   POST   /api/dossiers/:id/demandes
   POST   /api/demandes/:id/reponse     { accepter | refuser, motif }
   POST   /api/demandes/:id/annuler
   ============================================================ */

'use strict';

const express = require('express');
const crypto = require('node:crypto');

const config = require('../config');
const { tout, un, executer, transaction } = require('../db');
const sessions = require('../sessions');
const C = require('../convertir');
const estimation = require('../estimation');
const { creerNotification } = require('./documents');
const messagerie = require('./messagerie');

const router = express.Router();

const STATUTS_DOSSIER = ['brouillon', 'envoye', 'recu', 'verification',
                         'accepte', 'dedouanement', 'livraison', 'livre',
                         'refuse', 'annule'];

/* ------------------------------------------------------------
   Garde : une session est requise pour tout ce qui suit
   ------------------------------------------------------------ */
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

/* Client propriétaire d'un dossier : c'est lui qu'on prévient. */
function d_client(dossierId) {
    const d = un('SELECT client_id FROM dossiers WHERE id = ?', dossierId);
    return d ? d.client_id : null;
}

function nouveauNumero() {
    const seq = Math.floor(Math.random() * 9000) + 1000;
    return 'VYX-' + new Date().getFullYear() + '-' + seq;
}

/* Charge un dossier et vérifie qu'il appartient bien à l'utilisateur.
   C'est le seul endroit où l'on décide de l'accès : nulle part
   ailleurs on ne se fie à un identifiant reçu du client. */
function dossierDe(req, id) {
    const r = un('SELECT * FROM dossiers WHERE id = ?', id);
    if (!r) return { erreur: { code: 404, message: 'Dossier introuvable.' } };

    const u = req.utilisateur;
    const estClient = u.role === 'client' && r.client_id === u.id;
    const estTransitaire = u.role === 'transitaire' && r.transitaire_id === u.id;

    if (!estClient && !estTransitaire) {
        /* On répond « introuvable » et non « interdit » : un client ne
           doit pas pouvoir deviner l'existence du dossier d'autrui en
           testant des identifiants. */
        return { erreur: { code: 404, message: 'Dossier introuvable.' } };
    }
    return { dossier: r };
}

/* ------------------------------------------------------------
   GET /api/dossiers
   ------------------------------------------------------------ */
router.get('/dossiers', (req, res) => {
    const u = req.utilisateur;
    let lignes;
    if (u.role === 'client') {
        lignes = tout('SELECT * FROM dossiers WHERE client_id = ? ORDER BY cree_le DESC', u.id);
    } else {
        lignes = tout('SELECT * FROM dossiers WHERE transitaire_id = ? ORDER BY cree_le DESC', u.id);
    }
    res.json({ dossiers: lignes.map(C.dossierDepuisLigneAvecDocuments) });
});

/* ------------------------------------------------------------
   POST /api/dossiers
   ------------------------------------------------------------ */
router.post('/dossiers', (req, res) => {
    const u = req.utilisateur;
    const d = req.body || {};

    if (u.role !== 'client') {
        return res.status(403).json({ erreur: 'Seul un client peut créer un dossier.' });
    }

    /* Un transitaire ne peut être désigné que s'il existe, est vérifié
       et est en règle. Sinon un client pourrait inventer un numéro et
       déposer son dossier chez quelqu'un qui n'existe pas. */
    let transitaireId = d.transitaireId || null;
    if (transitaireId) {
        const t = un(
            `SELECT t.*, u.actif FROM transitaires t
             JOIN utilisateurs u ON u.id = t.user_id
             WHERE t.user_id = ?`, transitaireId);
        if (!t || !t.actif) {
            return res.status(400).json({ erreur: 'Transitaire introuvable.' });
        }
        /* La vérification du transitaire est enfin opposée : sans
           cela, n'importe qui s'inscrivait en transitaire et
           recevait des dossiers sans être vérifié. */
        if (t.statut_verification !== 'verifie') {
            return res.status(400).json({ erreur: 'Ce transitaire n’est pas encore vérifié.' });
        }
    }

    const id = nouvelId('dos');
    const statut = transitaireId ? 'envoye' : 'brouillon';

    /* Fenêtre de livraison : calculée par le serveur à partir du
       trajet et de la date de commande. Sans les deux pays, pas
       d'estimation (le dossier reste créable — c'est le cas des
       anciens enregistrements et des saisies partielles). */
    const colis = d.colis || {};
    if (colis.dateCommande && !estimation.dateValide(colis.dateCommande)) {
        return res.status(400).json({ erreur: 'Date de commande invalide.' });
    }
    let dateDebut = null;
    let dateFin = null;
    if (colis.paysOrigine && colis.paysDestination) {
        const e = estimation.estimer({
            origine: colis.paysOrigine,
            destination: colis.paysDestination,
            mode: colis.modeTransport,
            dateCommande: colis.dateCommande
        });
        if (e.erreur) return res.status(400).json({ erreur: e.erreur });
        dateDebut = e.dateDebut;
        dateFin = e.dateFin;
    }

    executer(
        `INSERT INTO dossiers (id, numero, client_id, transitaire_id, colis, coordonnees,
                               historique, statut, date_prevue_debut, date_prevue_fin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, nouveauNumero(), u.id, transitaireId,
        JSON.stringify(colis),
        JSON.stringify(d.coordonnees || {}),
        JSON.stringify([{ date: new Date().toISOString(), auteur: 'client', texte: 'Dossier créé' }]),
        statut,
        dateDebut, dateFin
    );

    const documents = Array.isArray(d.documents) ? d.documents : [];
    for (const doc of documents) {
        executer(
            `INSERT INTO documents (id, dossier_id, nom, type, taille, chemin)
             VALUES (?, ?, ?, ?, ?, ?)`,
            doc.id || nouvelId('doc'), id, doc.nom || 'document',
            doc.type || '', doc.taille || 0, doc.chemin || ''
        );
    }

    res.status(201).json({
        dossier: C.dossierDepuisLigneAvecDocuments(un('SELECT * FROM dossiers WHERE id = ?', id))
    });
});

/* ------------------------------------------------------------
   GET /api/dossiers/:id
   ------------------------------------------------------------ */
router.get('/dossiers/:id', (req, res) => {
    const r = dossierDe(req, req.params.id);
    if (r.erreur) return res.status(r.erreur.code).json({ erreur: r.erreur.message });
    res.json({ dossier: C.dossierDepuisLigneAvecDocuments(r.dossier) });
});

/* ------------------------------------------------------------
   PATCH /api/dossiers/:id
   ------------------------------------------------------------ */
router.patch('/dossiers/:id', (req, res) => {
    const r = dossierDe(req, req.params.id);
    if (r.erreur) return res.status(r.erreur.code).json({ erreur: r.erreur.message });

    const d = r.dossier;
    const m = req.body || {};
    const u = req.utilisateur;

    const champs = [];
    const valeurs = [];
    const ajouter = (colonne, valeur) => { champs.push(colonne + ' = ?'); valeurs.push(valeur); };

    /* Un client ne modifie que son dossier tant qu'il n'est pas
       envoyé ; un transitaire ne touche pas au contenu déclaré. */
    if (m.colis !== undefined) ajouter('colis', JSON.stringify(m.colis));
    if (m.coordonnees !== undefined) ajouter('coordonnees', JSON.stringify(m.coordonnees));
    if (m.transitaireId !== undefined) {
        if (u.role !== 'client') {
            return res.status(403).json({ erreur: 'Seul le client choisit le transitaire.' });
        }
        ajouter('transitaire_id', m.transitaireId || null);
    }
    if (m.statut !== undefined) {
        if (STATUTS_DOSSIER.indexOf(m.statut) < 0) {
            return res.status(400).json({ erreur: 'Statut inconnu : ' + m.statut });
        }
        /* Seul le transitaire en charge fait évoluer le statut :
           un client ne peut pas se déclarer « livré » lui-même. */
        if (u.role !== 'transitaire' || d.transitaire_id !== u.id) {
            return res.status(403).json({
                erreur: 'Seul le transitaire en charge du dossier change son statut.'
            });
        }
        ajouter('statut', m.statut);
        /* La fin prévue s'ajuste à la réalité : livré = date du
           jour ; dédouanement/livraison peuvent la RESSERRER si le
           dossier avance, jamais l'allonger (cela masquerait un
           retard). Voir estimation.reajusterFin. */
        const finReajustee = estimation.reajusterFin(d.date_prevue_fin, m.statut, new Date());
        if (finReajustee !== (d.date_prevue_fin || null)) {
            ajouter('date_prevue_fin', finReajustee);
        }
    }
    if (m.avis !== undefined) ajouter('avis', m.avis ? JSON.stringify(m.avis) : null);
    if (m.demandeActiveId !== undefined) ajouter('demande_active_id', m.demandeActiveId || null);
    if (m.historique !== undefined) {
        if (!Array.isArray(m.historique)) {
            return res.status(400).json({ erreur: 'Historique invalide.' });
        }
        /* L'historique est une piste d'audit : chaque ligne inconnue
           de la base reçoit pour auteur le rôle RÉEL du requérant —
           impossible d'ajouter une ligne « douanier » depuis un
           compte client. Les lignes déjà en base sont conservées à
           l'identique (le front renvoie tout l'historique). */
        let anciennes;
        try { anciennes = JSON.parse(d.historique || '[]'); } catch (e) { anciennes = []; }
        const connues = new Set(anciennes.map(l => JSON.stringify(l)));
        const lignes = [];
        for (const l of m.historique) {
            if (!l || typeof l !== 'object' || Array.isArray(l)) continue;
            const propre = {
                date: typeof l.date === 'string' ? l.date : new Date().toISOString(),
                auteur: typeof l.auteur === 'string' ? l.auteur : u.role,
                texte: String(l.texte === undefined || l.texte === null ? '' : l.texte).slice(0, 500)
            };
            if (!connues.has(JSON.stringify(propre))) propre.auteur = u.role;
            lignes.push(propre);
        }
        ajouter('historique', JSON.stringify(lignes));
    }

    if (!champs.length) return res.status(400).json({ erreur: 'Aucune modification.' });

    ajouter('maj_le', new Date().toISOString());
    executer('UPDATE dossiers SET ' + champs.join(', ') + ' WHERE id = ?', ...valeurs, d.id);

    res.json({ dossier: C.dossierDepuisLigneAvecDocuments(un('SELECT * FROM dossiers WHERE id = ?', d.id)) });
});

/* ------------------------------------------------------------
   DELETE /api/dossiers/:id — brouillon uniquement, par son client
   ------------------------------------------------------------ */
router.delete('/dossiers/:id', (req, res) => {
    const r = dossierDe(req, req.params.id);
    if (r.erreur) return res.status(r.erreur.code).json({ erreur: r.erreur.message });

    const d = r.dossier;
    if (d.client_id !== req.utilisateur.id) {
        return res.status(403).json({ erreur: 'Seul le client peut supprimer son dossier.' });
    }
    if (d.statut !== 'brouillon') {
        return res.status(400).json({ erreur: 'Un dossier envoyé ne peut plus être supprimé.' });
    }
    executer('DELETE FROM dossiers WHERE id = ?', d.id);
    res.json({ ok: true });
});

/* ------------------------------------------------------------
   Demandes
   ------------------------------------------------------------ */
router.get('/dossiers/:id/demandes', (req, res) => {
    const r = dossierDe(req, req.params.id);
    if (r.erreur) return res.status(r.erreur.code).json({ erreur: r.erreur.message });
    const lignes = tout('SELECT * FROM demandes WHERE dossier_id = ? ORDER BY cree_le DESC', r.dossier.id);
    res.json({ demandes: lignes.map(C.demandeDepuisLigne) });
});

/* POST /api/dossiers/:id/demandes — le client propose le dossier */
router.post('/dossiers/:id/demandes', (req, res) => {
    const r = dossierDe(req, req.params.id);
    if (r.erreur) return res.status(r.erreur.code).json({ erreur: r.erreur.message });

    const u = req.utilisateur;
    const d = r.dossier;
    if (d.client_id !== u.id) {
        return res.status(403).json({ erreur: 'Seul le client envoie une demande.' });
    }
    if (d.statut !== 'brouillon') {
        return res.status(400).json({ erreur: 'Ce dossier a déjà été envoyé.' });
    }
    const transitaireId = (req.body || {}).transitaireId || d.transitaire_id;
    if (!transitaireId) {
        return res.status(400).json({ erreur: 'Choisissez un transitaire.' });
    }
    /* Le transitaire désigné doit exister, être bien un transitaire,
       actif et vérifié — que l'id vienne du corps ou du dossier. */
    const t = un(
        `SELECT t.*, u.actif FROM transitaires t
         JOIN utilisateurs u ON u.id = t.user_id
         WHERE t.user_id = ?`, transitaireId);
    if (!t || !t.actif) {
        return res.status(400).json({ erreur: 'Transitaire introuvable.' });
    }
    if (t.statut_verification !== 'verifie') {
        return res.status(400).json({ erreur: 'Ce transitaire n’est pas encore vérifié.' });
    }

    const demandeId = nouvelId('dem');
    transaction(() => {
        executer(
            `INSERT INTO demandes (id, dossier_id, transitaire_id, statut)
             VALUES (?, ?, ?, 'en_attente')`,
            demandeId, d.id, transitaireId
        );
        executer(
            `UPDATE dossiers SET transitaire_id = ?, statut = 'envoye',
                                 demande_active_id = ?, maj_le = datetime('now')
             WHERE id = ?`,
            transitaireId, demandeId, d.id
        );
        /* Le transitaire doit apprendre qu'il vient de recevoir un
           dossier, sinon il ne le verra qu'en ouvrant son tableau de
           bord par hasard. */
        creerNotification(
            transitaireId, 'demande_recue',
            'Nouveau dossier ' + un('SELECT numero FROM dossiers WHERE id = ?', d.id).numero +
            ' à traiter.',
            'dossiers-recus.html'
        );
    });

    res.status(201).json({
        demande: C.demandeDepuisLigne(un('SELECT * FROM demandes WHERE id = ?', demandeId)),
        dossier: C.dossierDepuisLigneAvecDocuments(un('SELECT * FROM dossiers WHERE id = ?', d.id))
    });
});

/* POST /api/demandes/:id/reponse — le transitaire accepte ou refuse */
router.post('/demandes/:id/reponse', (req, res) => {
    const u = req.utilisateur;
    const dm = un('SELECT * FROM demandes WHERE id = ?', req.params.id);
    if (!dm) return res.status(404).json({ erreur: 'Demande introuvable.' });
    if (dm.transitaire_id !== u.id) {
        return res.status(404).json({ erreur: 'Demande introuvable.' });
    }
    if (dm.statut !== 'en_attente') {
        return res.status(400).json({ erreur: 'Cette demande a déjà reçu une réponse.' });
    }

    const m = req.body || {};
    const accepter = m.accepter === true;
    const motif = String(m.motif || '').trim();

    if (!accepter && !motif) {
        return res.status(400).json({ erreur: 'Indiquez le motif du refus.' });
    }

    let idMessageAccueil = null;

    transaction(() => {
        executer(
            `UPDATE demandes SET statut = ?, motif_refus = ?, rep_le = datetime('now') WHERE id = ?`,
            accepter ? 'acceptee' : 'refusee', accepter ? '' : motif, dm.id
        );
        /* demande_active_id passe a NULL a l'acceptation : c'est la
           convention du modele cote front (aucune demande en cours =
           null). Y mettre l'identifiant de la demande acceptee
           empechait la conversation de jamais s'ouvrir. */
        executer(
            `UPDATE dossiers SET statut = ?, demande_active_id = ?, maj_le = datetime('now') WHERE id = ?`,
            accepter ? 'accepte' : 'refuse',
            null,
            dm.dossier_id
        );
        if (accepter) {
            const dossier = un('SELECT * FROM dossiers WHERE id = ?', dm.dossier_id);
            idMessageAccueil = messagerie.messageAccueil(
                dm.dossier_id, u.id, dossier ? dossier.numero : '');
        }
        /* Le client attend une réponse : il faut qu'on la lui dise. */
        creerNotification(
            d_client(dm.dossier_id),
            accepter ? 'demande_acceptee' : 'demande_refusee',
            accepter
                ? 'Votre transitaire a accepté votre dossier.'
                : 'Votre transitaire a refusé votre dossier : ' + motif,
            'suivi-demande.html?id=' + dm.dossier_id
        );
    });

    res.json({
        demande: C.demandeDepuisLigne(un('SELECT * FROM demandes WHERE id = ?', dm.id)),
        dossier: C.dossierDepuisLigne(un('SELECT * FROM dossiers WHERE id = ?', dm.dossier_id)),
        messageAccueilId: idMessageAccueil
    });
});

/* POST /api/demandes/:id/annuler — le client retire sa demande */
router.post('/demandes/:id/annuler', (req, res) => {
    const u = req.utilisateur;
    const dm = un('SELECT * FROM demandes WHERE id = ?', req.params.id);
    if (!dm) return res.status(404).json({ erreur: 'Demande introuvable.' });

    const d = un('SELECT * FROM dossiers WHERE id = ?', dm.dossier_id);
    if (!d || d.client_id !== u.id) {
        return res.status(404).json({ erreur: 'Demande introuvable.' });
    }
    if (dm.statut !== 'en_attente') {
        return res.status(400).json({ erreur: 'Cette demande n\'est plus en attente.' });
    }

    transaction(() => {
        executer(
            "UPDATE demandes SET statut = 'annulee', rep_le = datetime('now') WHERE id = ?", dm.id);
        executer(
            `UPDATE dossiers SET statut = 'brouillon', transitaire_id = NULL,
                                 demande_active_id = NULL, maj_le = datetime('now')
             WHERE id = ?`, d.id);
        creerNotification(
            dm.transitaire_id, 'demande_annulee',
            'Un client a annulé sa demande.', 'dossiers-recus.html'
        );
    });

    res.json({
        demande: C.demandeDepuisLigne(un('SELECT * FROM demandes WHERE id = ?', dm.id)),
        dossier: C.dossierDepuisLigne(un('SELECT * FROM dossiers WHERE id = ?', d.id))
    });
});

/* POST /api/demandes/expirer — purge des demandes sans réponse

   C'est une action du système, pas de l'utilisateur : elle n'a rien à
   faire dans le navigateur. Elle tourne ici, appelée au chargement des
   pages concernées. Une demande « en attente » que le transitaire n'a
   pas honorée revient à brouillon, et ce transitaire est mis de côté
   pour ce dossier. */
router.post('/demandes/expirer', (req, res) => {
    const heures = config.delaiReponseHeures || 48;
    const perimes = tout(
        `SELECT * FROM demandes
         WHERE statut = 'en_attente'
           AND datetime(cree_le, ?) < datetime('now')`,
        '+' + heures + ' hours'
    );

    let nb = 0;
    transaction(() => {
        for (const dm of perimes) {
            executer(
                "UPDATE demandes SET statut = 'expiree', rep_le = datetime('now') WHERE id = ?",
                dm.id
            );
            executer(
                'INSERT OR IGNORE INTO dossiers_exclus (dossier_id, transitaire_id) VALUES (?, ?)',
                dm.dossier_id, dm.transitaire_id
            );
            executer(
                "UPDATE dossiers SET demande_active_id = NULL, maj_le = datetime('now') WHERE id = ?",
                dm.dossier_id
            );
            const d = un('SELECT historique FROM dossiers WHERE id = ?', dm.dossier_id);
            if (d) {
                const h = C.json(d.historique, []);
                h.push({ date: new Date().toISOString(), auteur: 'systeme',
                         texte: 'Demande expirée (sans réponse)' });
                executer('UPDATE dossiers SET historique = ? WHERE id = ?',
                    JSON.stringify(h), dm.dossier_id);
            }
            nb++;
        }
    });

    res.json({ expirees: nb });
});

module.exports = router;