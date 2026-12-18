/* ============================================================
   VyRixcoli - routes des annonces maritimes
   ------------------------------------------------------------
   GET /api/annonces[?port=BJ]
   Liste publique des dernières annonces publiées par les
   compagnies maritimes (via l'administration pour l'instant) :
   arrivée, incident, disponibilité du conteneur.

   La publication et la suppression se font dans /api/admin/annonces
   (routes/admin.js), réservées aux administrateurs.
   ============================================================ */

'use strict';

const express = require('express');

const { tout } = require('../db');

const router = express.Router();

function annonceDepuisLigne(a) {
    return {
        id: a.id,
        societe: a.societe,
        port: a.port || '',
        type: a.type,
        navire: a.navire || '',
        message: a.message || '',
        dateAnnonce: a.date_annonce || null,
        creeLe: a.cree_le
    };
}

router.get('/annonces', (req, res) => {
    const port = String(req.query.port || '').toUpperCase().slice(0, 3);
    const lignes = port
        ? tout(
            `SELECT * FROM annonces_maritimes
              WHERE port = ? OR port = ''
              ORDER BY cree_le DESC LIMIT 20`, port)
        : tout('SELECT * FROM annonces_maritimes ORDER BY cree_le DESC LIMIT 20');
    res.json({ annonces: lignes.map(annonceDepuisLigne) });
});

module.exports = { router, annonceDepuisLigne };
