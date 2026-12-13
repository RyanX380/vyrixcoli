/* ============================================================
   VyRixcoli — routes du formulaire de contact
   ------------------------------------------------------------
   POST /api/contact : enregistre le message en base.

   Aucun e-mail n'est encore envoyé (aucun fournisseur n'est
   branché) : le message est lisible dans l'administration, qui
   peut répondre par e-mail ou sur WhatsApp.
   ============================================================ */

'use strict';

const express = require('express');
const crypto = require('node:crypto');

const { executer } = require('../db');
const limite = require('../limite');
const { envoyerEmail, destinataireAdmin } = require('../notifications-externes');

const router = express.Router();

router.post('/contact',
    limite.middleware('contact', req => (req.body || {}).email),
    async (req, res) => {
        const d = req.body || {};
        const nom = String(d.nom || '').trim().slice(0, 120);
        const email = String(d.email || '').trim().toLowerCase().slice(0, 200);
        const sujet = String(d.sujet || '').trim().slice(0, 150);
        const message = String(d.message || '').trim().slice(0, 4000);

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ erreur: 'Adresse e-mail invalide.' });
        }
        if (!message) {
            return res.status(400).json({ erreur: 'Le message est vide.' });
        }

        const id = 'ct_' + crypto.randomBytes(8).toString('hex');
        executer(
            `INSERT INTO messages_contact (id, nom, email, sujet, message)
             VALUES (?, ?, ?, ?, ?)`,
            id, nom, email, sujet, message
        );

        /* Prévenir l'administrateur par e-mail si le fournisseur est
           configuré. Un échec d'envoi n'annule pas le message : il
           reste lisible dans l'administration. */
        const admin = destinataireAdmin();
        if (admin) {
            await envoyerEmail({
                destinataire: admin,
                sujet: 'Nouveau message de contact' + (sujet ? ' : ' + sujet : ''),
                texte: 'De : ' + (nom || 'Anonyme') + ' <' + email + '>\n\n' + message
            });
        }

        return res.status(201).json({
            ok: true,
            message: 'Message enregistré. Nous vous répondrons par e-mail ou sur WhatsApp.'
        });
    });

module.exports = router;
