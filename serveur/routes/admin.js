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
const fs = require('node:fs');
const path = require('node:path');

const { un, tout, executer, transaction } = require('../db');
const sessions = require('../sessions');
const saisons = require('../saisons');
const sauvegarde = require('../sauvegarde');
const { annonceDepuisLigne, societeDepuisLigne, escaleDepuisLigne } = require('./annonces');

const router = express.Router();

const TOURS = 10;

function nouvelId(prefixe) {
    return prefixe + '_' + crypto.randomBytes(8).toString('hex');
}

/* Trace une action d'administration dans le journal. */
function journaliser(adminId, action, cible, details) {
    executer(
        'INSERT INTO journal_admin (id, admin_id, action, cible, details) VALUES (?, ?, ?, ?, ?)',
        nouvelId('ja'), adminId, action, String(cible || ''), String(details || '')
    );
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
    journaliser(req.admin.id, 'verification-transitaire', req.params.id, statut);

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
    journaliser(req.admin.id, 'changement-saison', '', choix);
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
    journaliser(req.admin.id, 'reinitialisation-mot-de-passe', u.id, u.email);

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

/* ------------------------------------------------------------
   Sociétés maritimes (annuaire public)
   ------------------------------------------------------------ */
router.get('/admin/maritimes', (req, res) => {
    res.json({
        societes: tout(
            `SELECT s.*, u.email FROM societes_maritimes s
               LEFT JOIN utilisateurs u ON u.id = s.user_id
              ORDER BY s.nom`
        ).map(l => Object.assign(societeDepuisLigne(l), { email: l.email || null }))
    });
});

/* Crée la société et, si un e-mail est fourni, son compte de connexion
   (espace maritime). */
router.post('/admin/maritimes', async (req, res) => {
    const d = req.body || {};
    const nom = String(d.nom || '').trim().slice(0, 120);
    if (!nom) return res.status(400).json({ erreur: 'Le nom de la société est requis.' });

    const email = String(d.email || '').trim().toLowerCase().slice(0, 200);
    const mdp = String(d.motDePasse || '');
    let userId = null;

    if (email || mdp) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ erreur: 'Adresse e-mail invalide.' });
        }
        if (mdp.length < 8 || !/[a-zA-Z]/.test(mdp) || !/[0-9]/.test(mdp)) {
            return res.status(400).json({ erreur: 'Mot de passe : 8 caractères minimum, avec une lettre et un chiffre.' });
        }
        if (un('SELECT id FROM utilisateurs WHERE email = ?', email)) {
            return res.status(409).json({ erreur: 'Cette adresse ne peut pas être utilisée.' });
        }
        userId = nouvelId('cl');
        const hash = await bcrypt.hash(mdp, TOURS);
        executer(
            `INSERT INTO utilisateurs (id, role, nom, email, mot_de_passe, est_maritime)
             VALUES (?, 'client', ?, ?, ?, 1)`,
            userId, nom, email, hash
        );
    }

    const id = nouvelId('sm');
    executer(
        `INSERT INTO societes_maritimes (id, user_id, nom, lignes, escales, contact, site)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, userId, nom,
        String(d.lignes || '').trim().slice(0, 300),
        String(d.escales || '').trim().slice(0, 300),
        String(d.contact || '').trim().slice(0, 200),
        String(d.site || '').trim().slice(0, 200)
    );
    res.status(201).json({
        societe: Object.assign(
            societeDepuisLigne(un('SELECT * FROM societes_maritimes WHERE id = ?', id)),
            { email: email || null }
        )
    });
});

router.delete('/admin/maritimes/:id', (req, res) => {
    const s = un('SELECT id FROM societes_maritimes WHERE id = ?', req.params.id);
    if (!s) return res.status(404).json({ erreur: 'Société introuvable.' });
    executer('DELETE FROM societes_maritimes WHERE id = ?', req.params.id);
    res.json({ ok: true });
});

/* ------------------------------------------------------------
   Escales des navires (calendrier public)
   ------------------------------------------------------------ */
router.get('/admin/escales', (req, res) => {
    res.json({
        escales: tout(
            `SELECT * FROM escales_maritimes
              ORDER BY arrivee IS NULL, arrivee, cree_le DESC LIMIT 100`
        ).map(escaleDepuisLigne)
    });
});

router.post('/admin/escales', (req, res) => {
    const d = req.body || {};
    const societe = String(d.societe || '').trim().slice(0, 120);
    const navire = String(d.navire || '').trim().slice(0, 120);
    const port = String(d.port || '').toUpperCase().slice(0, 3);
    const jour = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null);
    const arrivee = jour(d.arrivee);
    const depart = jour(d.depart);
    const note = String(d.note || '').trim().slice(0, 500);

    if (!navire && !societe) {
        return res.status(400).json({ erreur: 'Indiquez au moins le navire ou la société.' });
    }
    if (arrivee && depart && depart < arrivee) {
        return res.status(400).json({ erreur: 'Le départ ne peut pas précéder l\'arrivée.' });
    }

    const id = nouvelId('es');
    executer(
        `INSERT INTO escales_maritimes (id, societe, navire, port, arrivee, depart, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, societe, navire, port, arrivee, depart, note
    );
    res.status(201).json({
        escale: escaleDepuisLigne(un('SELECT * FROM escales_maritimes WHERE id = ?', id))
    });
});

router.delete('/admin/escales/:id', (req, res) => {
    const e = un('SELECT id FROM escales_maritimes WHERE id = ?', req.params.id);
    if (!e) return res.status(404).json({ erreur: 'Escale introuvable.' });
    executer('DELETE FROM escales_maritimes WHERE id = ?', req.params.id);
    res.json({ ok: true });
});

/* ------------------------------------------------------------
   Fiche détaillée d'un compte
   ------------------------------------------------------------ */
router.get('/admin/comptes/:id', (req, res) => {
    const u = un('SELECT * FROM utilisateurs WHERE id = ?', req.params.id);
    if (!u) return res.status(404).json({ erreur: 'Compte introuvable.' });

    const transitaire = un('SELECT * FROM transitaires WHERE user_id = ?', u.id);
    const abonnement = un('SELECT * FROM abonnements WHERE transitaire_id = ?', u.id);

    res.json({
        utilisateur: {
            id: u.id, nom: u.nom, email: u.email, telephone: u.telephone || '',
            pays: u.pays || '', role: u.role, estAdmin: !!u.est_admin,
            estMaritime: !!u.est_maritime, actif: !!u.actif, creeLe: u.cree_le
        },
        transitaire: transitaire ? {
            societe: transitaire.societe, registre: transitaire.registre || '',
            statutVerification: transitaire.statut_verification,
            noteMoyenne: transitaire.note_moyenne || 0,
            nombreAvis: transitaire.nombre_avis || 0
        } : null,
        abonnement: abonnement ? {
            statut: abonnement.statut, debut: abonnement.debut, fin: abonnement.fin
        } : null,
        dossiersClient: tout(
            `SELECT id, numero, statut, transitaire_id, cree_le
               FROM dossiers WHERE client_id = ? ORDER BY cree_le DESC LIMIT 100`, u.id),
        dossiersTransitaire: tout(
            `SELECT id, numero, statut, client_id, cree_le
               FROM dossiers WHERE transitaire_id = ? ORDER BY cree_le DESC LIMIT 100`, u.id),
        paiements: tout(
            `SELECT id, montant, devise, mode, reference, statut, cree_le
               FROM paiements WHERE transitaire_id = ? ORDER BY cree_le DESC LIMIT 100`, u.id),
        messages: tout(
            `SELECT m.id, m.texte, m.cree_le, m.expediteur_id, c.id AS conversation_id
               FROM messages m JOIN conversations c ON c.id = m.conversation_id
              WHERE c.a_id = ? OR c.b_id = ?
              ORDER BY m.cree_le DESC LIMIT 30`, u.id, u.id),
        notifications: un('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?', u.id).n
    });
});

/* ------------------------------------------------------------
   Suspension / réactivation d'un compte
   ------------------------------------------------------------ */
router.post('/admin/comptes/:id/suspension', (req, res) => {
    const cible = un('SELECT * FROM utilisateurs WHERE id = ?', req.params.id);
    if (!cible) return res.status(404).json({ erreur: 'Compte introuvable.' });
    if (cible.id === req.admin.id) {
        return res.status(400).json({ erreur: 'Vous ne pouvez pas suspendre votre propre compte.' });
    }
    if (cible.est_admin) {
        return res.status(403).json({ erreur: 'Un administrateur ne peut pas être suspendu ici.' });
    }

    const suspendre = !!(req.body || {}).suspendre;
    executer('UPDATE utilisateurs SET actif = ? WHERE id = ?', suspendre ? 0 : 1, cible.id);
    if (suspendre) executer('DELETE FROM sessions WHERE user_id = ?', cible.id);
    journaliser(req.admin.id, suspendre ? 'suspension-compte' : 'reactivation-compte',
        cible.id, cible.email);

    res.json({
        ok: true,
        actif: !suspendre,
        message: suspendre ? 'Compte suspendu.' : 'Compte réactivé.'
    });
});

/* ------------------------------------------------------------
   Export des données d'un compte (JSON)
   ------------------------------------------------------------
   Jamais le mot de passe ni les jetons de session.
   ------------------------------------------------------------ */
router.get('/admin/comptes/:id/export', (req, res) => {
    const u = un('SELECT * FROM utilisateurs WHERE id = ?', req.params.id);
    if (!u) return res.status(404).json({ erreur: 'Compte introuvable.' });

    const donnees = {
        genereLe: new Date().toISOString(),
        utilisateur: {
            id: u.id, role: u.role, nom: u.nom, email: u.email,
            telephone: u.telephone || '', pays: u.pays || '',
            adresse: u.adresse || '', ville: u.ville || '',
            estAdmin: !!u.est_admin, estMaritime: !!u.est_maritime,
            actif: !!u.actif, creeLe: u.cree_le
        },
        transitaire: un('SELECT * FROM transitaires WHERE user_id = ?', u.id) || null,
        abonnement: un('SELECT * FROM abonnements WHERE transitaire_id = ?', u.id) || null,
        dossiers: tout(
            `SELECT id, numero, client_id, transitaire_id, colis, coordonnees, historique,
                    avis, statut, regime, regime_confirme_le, date_prevue_debut, date_prevue_fin,
                    cree_le, maj_le
               FROM dossiers WHERE client_id = ? OR transitaire_id = ?
              ORDER BY cree_le`, u.id, u.id),
        documents: tout(
            `SELECT id, dossier_id, nom, type, taille, cree_le FROM documents
              WHERE dossier_id IN (SELECT id FROM dossiers WHERE client_id = ? OR transitaire_id = ?)`,
            u.id, u.id),
        demandes: tout(
            `SELECT * FROM demandes WHERE transitaire_id = ?
                OR dossier_id IN (SELECT id FROM dossiers WHERE client_id = ?)`,
            u.id, u.id),
        devis: tout('SELECT * FROM devis WHERE transitaire_id = ?', u.id),
        paiements: tout('SELECT * FROM paiements WHERE transitaire_id = ?', u.id),
        messages: tout(
            `SELECT m.* FROM messages m JOIN conversations c ON c.id = m.conversation_id
              WHERE c.a_id = ? OR c.b_id = ? ORDER BY m.cree_le`, u.id, u.id),
        notifications: tout('SELECT * FROM notifications WHERE user_id = ? ORDER BY cree_le', u.id),
        avis: tout('SELECT * FROM avis WHERE transitaire_id = ? OR client_id = ?', u.id, u.id)
    };

    journaliser(req.admin.id, 'export-donnees', u.id, u.email);
    res.setHeader('Content-Disposition',
        'attachment; filename="vyrixcoli-compte-' + u.id + '.json"');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(donnees, null, 2));
});

/* ------------------------------------------------------------
   GET /api/admin/journal
   Les 100 dernières actions d'administration, avec leur auteur.
   ------------------------------------------------------------ */
router.get('/admin/journal', (req, res) => {
    res.json({
        entrees: tout(
            `SELECT j.*, u.nom AS admin_nom, u.email AS admin_email
               FROM journal_admin j
               LEFT JOIN utilisateurs u ON u.id = j.admin_id
              ORDER BY j.cree_le DESC LIMIT 100`
        ).map(l => ({
            id: l.id,
            admin: l.admin_nom || 'compte supprimé',
            adminEmail: l.admin_email || '',
            action: l.action,
            cible: l.cible || '',
            details: l.details || '',
            creeLe: l.cree_le
        }))
    });
});

/* ------------------------------------------------------------
   Sauvegardes chiffrées du volume
   ------------------------------------------------------------ */
router.get('/admin/sauvegardes', (req, res) => {
    res.json({
        dossier: sauvegarde.DOSSIER,
        configure: !!process.env.SECRET_SAUVEGARDE,
        sauvegardes: sauvegarde.lister()
    });
});

router.post('/admin/sauvegarde', (req, res) => {
    try {
        const r = sauvegarde.creer();
        journaliser(req.admin.id, 'sauvegarde-volume', r.nom, r.taille + ' octets');
        res.status(201).json({ ok: true, sauvegarde: r });
    } catch (e) {
        res.status(400).json({ erreur: e.message });
    }
});

/* Téléchargement de la copie chiffrée, pour la garder hors du serveur. */
router.get('/admin/sauvegardes/:nom', (req, res) => {
    const nom = String(req.params.nom || '');
    if (path.basename(nom) !== nom || !/^vyrixcoli-.*\.db\.enc$/.test(nom)) {
        return res.status(400).json({ erreur: 'Nom de sauvegarde invalide.' });
    }
    const complet = path.join(sauvegarde.DOSSIER, nom);
    if (!fs.existsSync(complet)) {
        return res.status(404).json({ erreur: 'Sauvegarde introuvable.' });
    }
    journaliser(req.admin.id, 'telechargement-sauvegarde', nom, '');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="' + nom + '"');
    fs.createReadStream(complet).pipe(res);
});

module.exports = router;
