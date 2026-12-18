/* ============================================================
   VyRixcoli - webhooks des prestataires
   ------------------------------------------------------------
   POST /api/paiement/webhook

   Le prestataire de paiement notifie ici l'issue d'une transaction.
   Aucune session : l'appel vient du prestataire, pas d'un navigateur.
   La signature HMAC du corps brut est vérifiée avant toute écriture.
   ============================================================ */

'use strict';

const express = require('express');
const crypto = require('node:crypto');

const { un, executer, transaction } = require('../db');
const paiementExterne = require('../paiement-externe');

const router = express.Router();

function nouvelId(prefixe) {
    return prefixe + '_' + crypto.randomBytes(8).toString('hex');
}

router.post('/paiement/webhook', (req, res) => {
    if (!paiementExterne.verifierSignature(req.headers, req.rawBody)) {
        return res.status(401).json({ erreur: 'Signature invalide.' });
    }

    const evenement = req.body || {};
    const nomEvenement = String(evenement.name || '');
    const entite = evenement.entity || {};
    const t = entite.transaction || entite;
    const idExterne = String(t.id || '');

    if (!idExterne) return res.status(400).json({ erreur: 'Transaction absente.' });

    const p = un('SELECT * FROM paiements WHERE reference = ?', idExterne);
    if (!p) return res.status(404).json({ erreur: 'Paiement inconnu.' });

    if (/approved|succeeded/i.test(nomEvenement) || t.status === 'approved') {
        if (p.statut !== 'en_attente') return res.json({ ok: true, deja: true });

        transaction(() => {
            executer("UPDATE paiements SET statut = 'reussi', confirme_le = datetime('now') WHERE id = ?", p.id);

            const debut = new Date();
            const fin = new Date();
            fin.setMonth(fin.getMonth() + 1);
            const jourDebut = debut.toISOString().slice(0, 10);
            const jourFin = fin.toISOString().slice(0, 10);

            const existant = un('SELECT * FROM abonnements WHERE transitaire_id = ?', p.transitaire_id);
            if (existant) {
                executer("UPDATE abonnements SET statut = 'actif', debut = ?, fin = ? WHERE transitaire_id = ?",
                    jourDebut, jourFin, p.transitaire_id);
            } else {
                executer("INSERT INTO abonnements (transitaire_id, statut, debut, fin) VALUES (?, 'actif', ?, ?)",
                    p.transitaire_id, jourDebut, jourFin);
            }

            executer(
                "INSERT INTO notifications (id, user_id, type, texte, lien) VALUES (?, ?, 'abonnement', ?, 'abonnement.html')",
                nouvelId('nt'), p.transitaire_id,
                'Paiement reçu : abonnement actif jusqu au ' + jourFin
            );
        });
    } else if (/declined|canceled|failed/i.test(nomEvenement) ||
               ['declined', 'canceled', 'failed'].includes(t.status)) {
        executer("UPDATE paiements SET statut = 'echoue' WHERE id = ? AND statut = 'en_attente'", p.id);
    }

    return res.json({ ok: true });
});

module.exports = router;
