/* ============================================================
   VyRixcoli - routes de l'espace maritime
   ------------------------------------------------------------
   Réservées aux comptes marqués est_maritime = 1 et reliés à une
   société (societes_maritimes.user_id). Elles permettent à une
   compagnie de gérer ses propres annonces et escales.

   GET    /api/maritime/moi
   GET    /api/maritime/annonces       POST /api/maritime/annonces
   DELETE /api/maritime/annonces/:id
   GET    /api/maritime/escales        POST /api/maritime/escales
   DELETE /api/maritime/escales/:id

   Le public les lit par /api/annonces, /api/maritimes et /api/escales.
   ============================================================ */

'use strict';

const express = require('express');
const crypto = require('node:crypto');

const { un, tout, executer } = require('../db');
const sessions = require('../sessions');
const { annonceDepuisLigne, escaleDepuisLigne } = require('./annonces');

const router = express.Router();

function nouvelId(prefixe) {
    return prefixe + '_' + crypto.randomBytes(8).toString('hex');
}

router.use((req, res, next) => {
    const s = sessions.lireSession(req);
    const u = s
        ? un('SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', s.user_id)
        : null;
    if (!u) return res.status(401).json({ erreur: 'Connectez-vous.' });
    if (!u.est_maritime) {
        return res.status(403).json({ erreur: 'Espace réservé aux sociétés maritimes.' });
    }
    const societe = un('SELECT * FROM societes_maritimes WHERE user_id = ?', u.id);
    if (!societe) {
        return res.status(403).json({ erreur: 'Aucune société maritime reliée à ce compte.' });
    }
    req.utilisateur = u;
    req.societe = societe;
    next();
});

router.get('/moi', (req, res) => {
    const s = req.societe;
    res.json({
        societe: {
            id: s.id, nom: s.nom, lignes: s.lignes || '', escales: s.escales || '',
            contact: s.contact || '', site: s.site || ''
        }
    });
});

/* ---------- Annonces ---------- */
router.get('/annonces', (req, res) => {
    res.json({
        annonces: tout(
            'SELECT * FROM annonces_maritimes WHERE societe = ? ORDER BY cree_le DESC LIMIT 50',
            req.societe.nom).map(annonceDepuisLigne)
    });
});

router.post('/annonces', (req, res) => {
    const d = req.body || {};
    const type = String(d.type || 'arrivee');
    const message = String(d.message || '').trim().slice(0, 2000);
    const port = String(d.port || '').toUpperCase().slice(0, 3);
    const navire = String(d.navire || '').trim().slice(0, 120);
    const dateAnnonce = /^\d{4}-\d{2}-\d{2}$/.test(String(d.dateAnnonce || '')) ? d.dateAnnonce : null;

    if (!message) return res.status(400).json({ erreur: 'Le message est requis.' });
    if (['arrivee', 'incident', 'disponibilite'].indexOf(type) === -1) {
        return res.status(400).json({ erreur: 'Type d\'annonce inconnu.' });
    }

    const id = nouvelId('an');
    executer(
        `INSERT INTO annonces_maritimes (id, societe, port, type, navire, message, date_annonce)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, req.societe.nom, port, type, navire, message, dateAnnonce
    );
    res.status(201).json({
        annonce: annonceDepuisLigne(un('SELECT * FROM annonces_maritimes WHERE id = ?', id))
    });
});

router.delete('/annonces/:id', (req, res) => {
    const a = un('SELECT * FROM annonces_maritimes WHERE id = ?', req.params.id);
    if (!a || a.societe !== req.societe.nom) {
        return res.status(404).json({ erreur: 'Annonce introuvable.' });
    }
    executer('DELETE FROM annonces_maritimes WHERE id = ?', a.id);
    res.json({ ok: true });
});

/* ---------- Escales ---------- */
router.get('/escales', (req, res) => {
    res.json({
        escales: tout(
            'SELECT * FROM escales_maritimes WHERE societe = ? ORDER BY arrivee IS NULL, arrivee DESC LIMIT 50',
            req.societe.nom).map(escaleDepuisLigne)
    });
});

router.post('/escales', (req, res) => {
    const d = req.body || {};
    const navire = String(d.navire || '').trim().slice(0, 120);
    const port = String(d.port || '').toUpperCase().slice(0, 3);
    const jour = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null);
    const arrivee = jour(d.arrivee);
    const depart = jour(d.depart);
    const note = String(d.note || '').trim().slice(0, 500);

    if (!navire) return res.status(400).json({ erreur: 'Le nom du navire est requis.' });
    if (arrivee && depart && depart < arrivee) {
        return res.status(400).json({ erreur: 'Le départ ne peut pas précéder l\'arrivée.' });
    }

    const id = nouvelId('es');
    executer(
        `INSERT INTO escales_maritimes (id, societe, navire, port, arrivee, depart, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, req.societe.nom, navire, port, arrivee, depart, note
    );
    res.status(201).json({
        escale: escaleDepuisLigne(un('SELECT * FROM escales_maritimes WHERE id = ?', id))
    });
});

router.delete('/escales/:id', (req, res) => {
    const e = un('SELECT * FROM escales_maritimes WHERE id = ?', req.params.id);
    if (!e || e.societe !== req.societe.nom) {
        return res.status(404).json({ erreur: 'Escale introuvable.' });
    }
    executer('DELETE FROM escales_maritimes WHERE id = ?', e.id);
    res.json({ ok: true });
});

module.exports = router;
