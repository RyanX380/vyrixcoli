/* ============================================================
   VyRixcoli — messagerie
   ------------------------------------------------------------
   GET  /api/messagerie                              conversations + non-lus
   GET  /api/dossiers/:id/messages                   fil de discussion
   POST /api/dossiers/:id/messages                   envoi
   POST /api/dossiers/:id/messages/lues             marquer lu

   Règle d'accès : on ne peut parler que sur un dossier dont on est
   le client ou le transitaire. Vérifié côté serveur, systématiquement.
   ============================================================ */

'use strict';

const express = require('express');
const crypto = require('node:crypto');

const { tout, un, executer } = require('../db');
const sessions = require('../sessions');
const C = require('../convertir');
const { creerNotification } = require('./documents');
const conversations = require('../conversations');

const router = express.Router();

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

/* Un dossier accessible ? Même règle que partout ailleurs. */
function dossierAccessible(req, id) {
    const d = un('SELECT * FROM dossiers WHERE id = ?', id);
    if (!d) return null;
    const u = req.utilisateur;
    const ok = (u.role === 'client' && d.client_id === u.id) ||
               (u.role === 'transitaire' && d.transitaire_id === u.id);
    return ok ? d : null;
}

const messageDepuisLigne = conversations.messageDepuisLigne;

/* Conversation créée à la volée : le fil d'un dossier n'existe pas
   tant que personne n'a parlé. On la crée au premier message, et on
   la retrouve ensuite. */
function conversationPour(dossierId, clientId, transitaireId) {
    let c = un('SELECT * FROM conversations WHERE dossier_id = ? AND a_id = ? AND b_id = ?',
        dossierId, clientId, transitaireId);
    if (!c) {
        const id = nouvelId('cnv');
        executer(
            'INSERT INTO conversations (id, dossier_id, a_id, b_id) VALUES (?, ?, ?, ?)',
            id, dossierId, clientId, transitaireId
        );
        c = un('SELECT * FROM conversations WHERE id = ?', id);
    }
    return c;
}

/* ============================================================
   POST /api/dossiers/:id/messages
   ============================================================ */
router.post('/dossiers/:id/messages', (req, res) => {
    const d = dossierAccessible(req, req.params.id);
    if (!d) return res.status(404).json({ erreur: 'Dossier introuvable.' });

    /* On ne parle pas dans le vide : un dossier doit avoir un
       transitaire avant qu'une conversation ait un sens. */
    if (!d.transitaire_id) {
        return res.status(400).json({ erreur: 'Ce dossier n\'est encore confié à aucun transitaire.' });
    }

    const texte = String((req.body || {}).texte || '').trim();
    if (!texte) return res.status(400).json({ erreur: 'Le message est vide.' });
    if (texte.length > 4000) return res.status(400).json({ erreur: 'Message trop long (4000 caractères maximum).' });

    const u = req.utilisateur;
    const cnversation = conversationPour(d.id, d.client_id, d.transitaire_id);
    const id = nouvelId('msg');

    executer(
        'INSERT INTO messages (id, conversation_id, expediteur_id, texte) VALUES (?, ?, ?, ?)',
        id, cnversation.id, u.id, texte
    );
    executer("UPDATE conversations SET maj_le = datetime('now') WHERE id = ?", cnversation.id);

    /* Le destinataire doit l'apprendre : c'est lui qui répondra. */
    const destinataire = (u.id === d.client_id) ? d.transitaire_id : d.client_id;
    creerNotification(
        destinataire, 'message',
        'Nouveau message sur le dossier ' + d.numero,
        'messagerie.html?dossier=' + d.id
    );

    res.status(201).json({
        message: messageDepuisLigne(un('SELECT * FROM messages WHERE id = ?', id))
    });
});

/* ============================================================
   GET /api/dossiers/:id/messages
   ============================================================ */
router.get('/dossiers/:id/messages', (req, res) => {
    const d = dossierAccessible(req, req.params.id);
    if (!d) return res.status(404).json({ erreur: 'Dossier introuvable.' });

    const lignes = tout(
        `SELECT m.*, m.rowid AS seq_ligne FROM messages m
         JOIN conversations c ON c.id = m.conversation_id
         WHERE c.dossier_id = ?
         ORDER BY m.cree_le ASC`, d.id
    );
    res.json({ messages: lignes.map(messageDepuisLigne) });
});

/* ============================================================
   POST /api/dossiers/:id/messages/lues
   ============================================================ */
router.post('/dossiers/:id/messages/lues', (req, res) => {
    const d = dossierAccessible(req, req.params.id);
    if (!d) return res.status(404).json({ erreur: 'Dossier introuvable.' });

    /* On ne marque comme lu que les messages reçus : un message qu'on
       vient d'ecrire n'est pas un message qu'on a "lu". */
    const r = executer(
        `UPDATE messages SET lu = 1
         WHERE conversation_id IN (SELECT id FROM conversations WHERE dossier_id = ?)
           AND expediteur_id <> ? AND lu = 0`,
        d.id, req.utilisateur.id
    );
    res.json({ ok: true, nombre: r.changes });
});

/* ============================================================
   GET /api/messagerie — la liste des conversations
   ============================================================ */
router.get('/messagerie', (req, res) => {
    res.json({ conversations: conversations.listePour(req.utilisateur) });
});

/* ============================================================
   Message d'accueil du transitaire
   ------------------------------------------------------------
   La version locale du site en envoyait un a l'acceptation d'une
   demande (« Bonjour, j'ai accepte votre dossier… »). Sans lui, le
   dossier changeait de statut en silence et le client ne comprenait
   pas d'ou venait la conversation.

   Exporte pour que dossiers.js l'appelle au moment de l'acceptation,
   comme le faisait le front avant le passage au serveur.
   ============================================================ */
function messageAccueil(dossierId, transitaireId, numero) {
    const d = un('SELECT * FROM dossiers WHERE id = ?', dossierId);
    if (!d) return null;
    const c = conversationPour(dossierId, d.client_id, transitaireId);
    const texte = 'Bonjour, j\'ai accepte votre dossier ' + numero +
                  '. Je suis a votre disposition pour la suite.';
    const id = nouvelId('msg');
    executer(
        'INSERT INTO messages (id, conversation_id, expediteur_id, texte) VALUES (?, ?, ?, ?)',
        id, c.id, transitaireId, texte
    );
    executer("UPDATE conversations SET maj_le = datetime('now') WHERE id = ?", c.id);
    return id;
}

module.exports = router;
module.exports.messageAccueil = messageAccueil;