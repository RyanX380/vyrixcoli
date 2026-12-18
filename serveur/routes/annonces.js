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

function societeDepuisLigne(s) {
    return {
        id: s.id,
        nom: s.nom,
        lignes: s.lignes || '',
        escales: s.escales || '',
        contact: s.contact || '',
        site: s.site || '',
        creeLe: s.cree_le
    };
}

function escaleDepuisLigne(e) {
    return {
        id: e.id,
        societe: e.societe || '',
        navire: e.navire || '',
        port: e.port || '',
        arrivee: e.arrivee || null,
        depart: e.depart || null,
        note: e.note || '',
        creeLe: e.cree_le
    };
}

/* Prochaines escales des navires (calendrier public). */
router.get('/escales', (req, res) => {
    const auj = new Date().toISOString().slice(0, 10);
    const lignes = tout(
        `SELECT * FROM escales_maritimes
          WHERE arrivee IS NULL OR depart IS NULL OR depart >= ?
          ORDER BY arrivee IS NULL, arrivee, cree_le DESC
          LIMIT 30`, auj);
    res.json({ escales: lignes.map(escaleDepuisLigne) });
});

/* Annuaire public des sociétés maritimes. */
router.get('/maritimes', (req, res) => {
    res.json({
        societes: tout('SELECT * FROM societes_maritimes ORDER BY nom').map(societeDepuisLigne)
    });
});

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

module.exports = { router, annonceDepuisLigne, societeDepuisLigne, escaleDepuisLigne };
