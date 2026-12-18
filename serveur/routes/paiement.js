/* ============================================================
   VyRixcoli — routes de paiement
   ------------------------------------------------------------
   Ce fichier gère le paiement de l'abonnement transitaire.

   ÉTAT ACTUEL : le paiement est encore en mode « démonstration ».
   Aucun prestataire (Orange Money, Wave, MTN MoMo…) n'est encore
   branché, car il faut d'abord choisir le prestataire et obtenir
   ses clés API. Le code ci-dessous prépare l'architecture :
   
     • POST /api/paiement/initier   → crée un paiement en attente
     • POST /api/paiement/confirmer → (démo) confirme le paiement
                                      et active l'abonnement
     • GET  /api/paiement/historique → liste des paiements
   
   Quand un prestataire sera choisi, il suffira de remplacer la
   fonction « confirmer » par l'appel à l'API du prestataire, et de
   vérifier le résultat dans une route de webhook.
   ============================================================ */

'use strict';

const express = require('express');
const crypto = require('node:crypto');

const config = require('../config');
const { tout, un, executer, transaction } = require('../db');
const sessions = require('../sessions');
const paiementExterne = require('../paiement-externe');

const router = express.Router();

/* ------------------------------------------------------------
   Garde : une session est requise pour tout ce qui suit.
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

/* ---------- Prestataires de paiement acceptés ---------- */
/* Seul le nom est affiché à l'utilisateur. L'intégration réelle
   (clés API, appels au prestataire) n'est pas encore implémentée :
   elle le sera dès qu'un prestataire aura été choisi et que ses
   clés auront été configurées côté serveur. */
const PRESTATAIRES = {
    orange: { nom: 'Orange Money', indicatif: '+229' },
    wave:   { nom: 'Wave',          indicatif: '+229' },
    momo:   { nom: 'MTN MoMo',      indicatif: '+229' }
};

function nouvelId(prefixe) {
    return prefixe + '_' + crypto.randomBytes(8).toString('hex');
}

/* Nombre de jours entiers avant l'échéance (négatif si dépassée). */
function joursAvantEcheance(fin) {
    if (!fin) return null;
    const ms = new Date(fin + 'T23:59:59') - new Date();
    return Math.floor(ms / 86400000);
}

/* ------------------------------------------------------------
   POST /api/paiement/initier
   Crée un paiement en attente. Le corps attendu :
     { montant, devise, mode ('orange'|'wave'|'momo'), telephone }
   ------------------------------------------------------------ */
router.post('/paiement/initier', async (req, res) => {
    const u = req.utilisateur;
    if (u.role !== 'transitaire') {
        return res.status(403).json({ erreur: 'Seul un transitaire peut souscrire un abonnement.' });
    }

    const d = req.body || {};
    /* Le montant vient du tarif serveur : celui éventuellement
       envoyé par le client est ignoré, il ne sert qu'à l'affichage. */
    const montant = config.abonnementMensuel;
    const devise = config.devise;
    const mode = d.mode;
    const telephone = String(d.telephone || '').replace(/\s/g, '');

    if (!montant || montant <= 0) {
        return res.status(400).json({ erreur: 'Montant invalide.' });
    }
    if (!PRESTATAIRES[mode]) {
        return res.status(400).json({ erreur: 'Prestataire de paiement inconnu.' });
    }
    if (!telephone || telephone.length < 8) {
        return res.status(400).json({ erreur: 'Numéro de téléphone invalide.' });
    }

    const id = nouvelId('pay');
    let reference = 'VYR-' + id.slice(-8).toUpperCase();
    let urlPaiement = null;

    /* Prestataire configuré : la vraie transaction se crée chez lui et
       son identifiant devient la référence utilisée par le webhook. */
    if (paiementExterne.estConfigure()) {
        const creation = await paiementExterne.creerPaiement({
            montant: montant,
            description: 'Abonnement VyRixcoli',
            telephone: telephone,
            email: u.email,
            nom: u.nom
        });
        if (!creation.ok) {
            return res.status(502).json({ erreur: 'Le prestataire de paiement est indisponible.' });
        }
        if (creation.id) reference = String(creation.id);
        urlPaiement = creation.url;
    }

    try {
        executer(
            `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
             VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
            id, u.id, montant, devise, mode, reference
        );
    } catch (e) {
        console.error('[paiement] ERREUR initier:', e);
        return res.status(500).json({ erreur: 'Impossible d’enregistrer le paiement.' });
    }

    return res.json({
        ok: true,
        id,
        reference,
        montant,
        devise,
        mode,
        prestataire: PRESTATAIRES[mode].nom,
        statut: 'en_attente',
        urlPaiement: urlPaiement,
        message: 'Paiement initié. Confirmez le paiement sur votre téléphone, puis validez ci-dessous.'
    });
});

/* ------------------------------------------------------------
   POST /api/paiement/confirmer
   (DÉMONSTRATION uniquement) Confirme un paiement en attente et
   active l'abonnement du transitaire.
   Dans la version finale, cette route sera remplacée par un
   webhook du prestataire qui notifie le paiement réel.
   ------------------------------------------------------------ */
router.post('/paiement/confirmer', (req, res) => {
    const u = req.utilisateur;
    if (u.role !== 'transitaire') {
        return res.status(403).json({ erreur: 'Accès interdit.' });
    }

    /* Sans prestataire réel, « confirmer » équivaut à s'offrir un
       abonnement gratuit : ce circuit n'est donc autorisé qu'en
       mode démonstration (hors production, ou VYR_PAIE_DEMO=1). */
    if (!config.paiementDemo) {
        return res.status(503).json({
            erreur: 'Paiement non disponible : aucun prestataire de paiement n’est encore branché.'
        });
    }

    const d = req.body || {};
    const id = d.id;
    if (!id) return res.status(400).json({ erreur: 'Identifiant de paiement manquant.' });

    const p = un('SELECT * FROM paiements WHERE id = ? AND transitaire_id = ?', id, u.id);
    if (!p) return res.status(404).json({ erreur: 'Paiement introuvable.' });
    if (p.statut !== 'en_attente') {
        return res.status(400).json({ erreur: 'Ce paiement a déjà été traité (' + p.statut + ').' });
    }

    try {
        transaction(() => {
            /* Marque le paiement comme réussi. */
            executer(
                `UPDATE paiements SET statut = 'reussi', confirme_le = datetime('now') WHERE id = ?`,
                id
            );

            /* Active / renouvelle l'abonnement (1 mois). */
            const debut = new Date();
            const fin = new Date();
            fin.setMonth(fin.getMonth() + 1);

            const existant = un('SELECT * FROM abonnements WHERE transitaire_id = ?', u.id);
            if (existant) {
                executer(
                    `UPDATE abonnements SET statut = 'actif', debut = ?, fin = ?
                     WHERE transitaire_id = ?`,
                    debut.toISOString().slice(0, 10), fin.toISOString().slice(0, 10), u.id
                );
            } else {
                executer(
                    `INSERT INTO abonnements (transitaire_id, statut, debut, fin)
                     VALUES (?, 'actif', ?, ?)`,
                    u.id, debut.toISOString().slice(0, 10), fin.toISOString().slice(0, 10)
                );
            }

            /* Notifie l'utilisateur. */
            executer(
                `INSERT INTO notifications (user_id, type, texte, lien, cree_le)
                 VALUES (?, 'abonnement', ?, 'abonnement.html', datetime('now'))`,
                u.id, 'Abonnement actif jusqu au ' + fin.toISOString().slice(0, 10)
            );
        });
    } catch (e) {
        console.error('[paiement] ERREUR confirmer:', e);
        return res.status(500).json({ erreur: 'Impossible de confirmer le paiement.' });
    }

    return res.json({
        ok: true,
        statut: 'reussi',
        message: 'Paiement confirmé. Votre abonnement est actif.'
    });
});

/* ------------------------------------------------------------
   GET /api/paiement/historique
   Liste les paiements de l'utilisateur connecté.
   ------------------------------------------------------------ */
router.get('/paiement/historique', (req, res) => {
    const u = req.utilisateur;
    const lignes = tout(
        `SELECT id, montant, devise, mode, statut, reference, cree_le
         FROM paiements WHERE transitaire_id = ?
         ORDER BY cree_le DESC`,
        u.id
    );
    return res.json({ paiements: lignes });
});

/* ------------------------------------------------------------
   GET /api/paiement/prestataires
   Retourne la liste des prestataires disponibles (pour le front).
   ------------------------------------------------------------ */
router.get('/paiement/prestataires', (req, res) => {
    const liste = Object.entries(PRESTATAIRES).map(([cle, p]) => ({
        cle,
        nom: p.nom,
        indicatif: p.indicatif
    }));
    return res.json({ prestataires: liste });
});

/* ------------------------------------------------------------
   GET /api/abonnement/statut
   Retourne le statut d'abonnement du transitaire connecté.
   ------------------------------------------------------------ */
router.get('/abonnement/statut', (req, res) => {
    const u = req.utilisateur;
    const ab = un('SELECT * FROM abonnements WHERE transitaire_id = ?', u.id);

    /* Accès gratuit en cours : le paiement est laissé de côté. Le
       statut réel reste renvoyé, mais le front n'affiche pas le
       formulaire de paiement. */
    const gratuit = {
        accesGratuit: config.accesGratuitActif(),
        jusquAu: config.accesGratuitJusquAu
    };

    if (!ab) {
        return res.json(Object.assign({ statut: 'aucun', joursRestants: 0 }, gratuit));
    }
    const ecart = joursAvantEcheance(ab.fin);

    if (ab.statut === 'essai' && ab.fin && ecart < 0) {
        return res.json(Object.assign({
            statut: 'suspendu', debut: ab.debut, fin: ab.fin,
            joursRetard: -ecart
        }, gratuit));
    }
    if (ab.statut === 'actif' && ab.fin && ecart < 0) {
        return res.json(Object.assign({
            statut: 'expire', debut: ab.debut, fin: ab.fin,
            joursRetard: -ecart
        }, gratuit));
    }
    return res.json(Object.assign({
        debut: ab.debut, fin: ab.fin, statut: ab.statut,
        joursRestants: ecart === null ? null : Math.max(0, ecart)
    }, gratuit));
});

module.exports = router;
