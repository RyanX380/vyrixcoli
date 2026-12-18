/* ============================================================
   VyRixcoli - routes des régimes douaniers
   ------------------------------------------------------------
   GET /api/regimes : liste publique des régimes et des intentions.
   Le Guide, le formulaire de dossier et le simulateur lisent cette
   route au lieu de recopier les textes dans chaque page.
   ============================================================ */

'use strict';

const express = require('express');
const regimes = require('../regimes');
const pieces = require('../pieces');

const router = express.Router();

router.get('/regimes', (req, res) => {
    res.json({
        regimes: regimes.listePublique(),
        intentions: regimes.INTENTIONS,
        intentionDefaut: regimes.INTENTION_DEFAUT
    });
});

/* Pièces exigées par type de marchandise (même source que le serveur). */
router.get('/pieces', (req, res) => {
    res.json({ pieces: pieces.liste() });
});

module.exports = router;
