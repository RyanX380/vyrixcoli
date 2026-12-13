/* ============================================================
   VyRixcoli — suivi de colis
   ------------------------------------------------------------
   GET /api/estimation                       (public)
   GET /api/suivi/recherche                  (compte)

   L'utilisateur ne saisit AUCUN numéro de suivi : trois
   informations suffisent — date de commande, pays d'expédition,
   pays de destination.

   - estimation : calcule la fenêtre de livraison (mode de
     transport DÉDUIT du trajet et affiché) — le service est
     public, donc limité en débit ;
   - recherche : retrouve les dossiers du compte qui
     correspondent à ces trois informations, en comparant la date
     saisie à celle des dossiers (tolérance de quelques jours : la
     commande précède souvent le dépôt). Un tiers ne voit jamais
     les dossiers d'autrui — la requête est filtrée sur le compte
     connecté.
   ============================================================ */

'use strict';

const express = require('express');

const limite = require('../limite');
const estimation = require('../estimation');
const sessions = require('../sessions');
const { tout, un } = require('../db');
const C = require('../convertir');

const router = express.Router();

/* La date saisie peut différer de celle du dossier : commande
   passée quelques jours avant le dépôt du dossier. */
const TOLERANCE_JOURS = 3;

/* Lit et valide les trois critères de recherche. Renvoie null et
   écrit la réponse d'erreur si l'un manque ou est invalide. */
function criteres(req, res) {
    const q = req.query || {};
    const date = String(q.date || '');
    const origine = String(q.origine || '').toUpperCase();
    const destination = String(q.destination || '').toUpperCase();

    if (!estimation.dateValide(date)) {
        res.status(400).json({
            erreur: 'Date de commande requise (format AAAA-MM-JJ, pas dans le futur, moins de 2 ans).'
        });
        return null;
    }
    if (!estimation.PAYS[origine]) {
        res.status(400).json({ erreur: 'Pays d’expédition inconnu.' });
        return null;
    }
    if (!estimation.PAYS[destination]) {
        res.status(400).json({ erreur: 'Pays de destination inconnu.' });
        return null;
    }
    return { date: date, origine: origine, destination: destination };
}

/* ------------------------------------------------------------
   GET /api/estimation — calcul public de la fenêtre
   ------------------------------------------------------------ */
router.get('/estimation', (req, res) => {
    /* Service public : sans limite, un robot en ferait sa
       calculatrice gratuite à notre place (CPU + mémoire). */
    const blocage = limite.autorise(req, 'estimation');
    if (blocage) {
        res.set('Retry-After', String(blocage.reessaiDans));
        return res.status(429).json({
            erreur: blocage.raison,
            reessaiDans: blocage.reessaiDans
        });
    }
    limite.noter(req, 'estimation');

    const c = criteres(req, res);
    if (!c) return;
    /* La date de la requête est la date de commande : sans ce
       renommage, estimer() retombait sur aujourd'hui. */
    const e = estimation.estimer({
        dateCommande: c.date,
        origine: c.origine,
        destination: c.destination
    });
    if (e.erreur) return res.status(400).json({ erreur: e.erreur });
    res.json({ estimation: e });
});

/* ------------------------------------------------------------
   GET /api/suivi/recherche — les dossiers du compte
   ------------------------------------------------------------ */
router.get('/suivi/recherche', (req, res) => {
    const s = sessions.lireSession(req);
    const u = s
        ? un('SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', s.user_id)
        : null;
    if (!u) return res.status(401).json({ erreur: 'Connectez-vous pour retrouver vos dossiers.' });

    const c = criteres(req, res);
    if (!c) return;

    /* Ses dossiers, et ceux-là seulement : la recherche ne doit
       jamais laisser deviner l'existence d'un dossier d'autrui. */
    const colonne = u.role === 'client' ? 'client_id' : 'transitaire_id';
    const lignes = tout(
        'SELECT * FROM dossiers WHERE ' + colonne + ' = ? ORDER BY cree_le DESC',
        u.id
    );

    const cible = Date.parse(c.date + 'T00:00:00Z');
    const trouves = [];
    for (const r of lignes) {
        const colis = C.json(r.colis, {});
        if (String(colis.paysOrigine || '').toUpperCase() !== c.origine) continue;
        if (String(colis.paysDestination || '').toUpperCase() !== c.destination) continue;

        /* Date de référence : la date de commande saisie dans le
           dossier, à défaut la date de création. */
        const dateDossier = (colis.dateCommande && estimation.dateValide(colis.dateCommande))
            ? colis.dateCommande
            : String(r.cree_le || '').slice(0, 10);
        const t = Date.parse(dateDossier + 'T00:00:00Z');
        if (isNaN(t) || Math.abs(t - cible) > TOLERANCE_JOURS * 86400000) continue;

        const d = C.dossierDepuisLigneAvecDocuments(r);
        d.estimation = {
            debut: r.date_prevue_debut || null,
            fin: r.date_prevue_fin || null,
            retardJours: estimation.retardJours(r.date_prevue_fin, r.statut, new Date())
        };
        trouves.push(d);
    }

    res.json({ dossiers: trouves });
});

module.exports = router;
