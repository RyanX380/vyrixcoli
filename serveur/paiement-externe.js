/* ============================================================
   VyRixcoli - paiement-externe.js
   ------------------------------------------------------------
   Couche du prestataire de paiement (Mobile Money).

   FedaPay pressenti : aucun prestataire n'est branché tant que le
   compte marchand n'est pas ouvert. Ce module prépare le terrain :

   - creerPaiement()      crée une transaction chez le prestataire ;
   - verifierSignature()  contrôle le webhook avec le secret partagé.

   Variables d'environnement :
   - FEDAPAY_SECRET_KEY       clé secrète (sans elle, rien n'est envoyé)
   - FEDAPAY_API_BASE         défaut : https://sandbox-api.fedapay.com/v1
   - FEDAPAY_WEBHOOK_SECRET   secret de signature du webhook
   - VYR_URL_PUBLIQUE         pour l'adresse de retour

   Aucun appel n'est fait sans clé : le site reste en mode démonstration.
   ============================================================ */

'use strict';

const crypto = require('node:crypto');

const config = require('./config');

function baseApi() {
    return (process.env.FEDAPAY_API_BASE || 'https://sandbox-api.fedapay.com/v1')
        .replace(/\/+$/, '');
}

function estConfigure() {
    return !!process.env.FEDAPAY_SECRET_KEY;
}

/* Crée une transaction et renvoie { ok, id, url } ou { ok:false, raison }.
   Le montant est en FCFA entiers (la devise XOF n'a pas de centimes). */
async function creerPaiement(donnees) {
    const d = donnees || {};
    const cle = process.env.FEDAPAY_SECRET_KEY;
    if (!cle) return { ok: false, raison: 'non-configure' };

    const montant = Math.round(Number(d.montant));
    if (!Number.isFinite(montant) || montant <= 0) {
        return { ok: false, raison: 'montant-invalide' };
    }

    const corps = {
        description: String(d.description || 'Paiement VyRixcoli').slice(0, 200),
        amount: montant,
        currency: { iso: 'XOF' },
        callback_url: (process.env.VYR_URL_PUBLIQUE || config.urlPublique) + '/pages/abonnement.html',
        customer: {
            firstname: String(d.nom || 'Client').slice(0, 60),
            lastname: String(d.prenom || 'VyRixcoli').slice(0, 60),
            email: String(d.email || 'client@vyrixcoli.app').slice(0, 120),
            phone_number: String(d.telephone || '')
        }
    };

    try {
        const r = await fetch(baseApi() + '/transactions', {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + cle,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(corps)
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
            console.error('[paiement] refusé :', r.status, j.message || '');
            return { ok: false, raison: 'refus', statut: r.status, message: j.message || null };
        }
        const t = (j['v1/transaction'] || j.transaction || j);
        return { ok: true, id: t.id || null, url: t.payment_url || null, brut: t };
    } catch (e) {
        console.error('[paiement] erreur réseau :', e.message);
        return { ok: false, raison: 'reseau' };
    }
}

/* Signature attendue : HMAC-SHA256 du corps brut, en hexadécimal,
   envoyé dans l'en-tête x-fedapay-signature. À reconfirmer avec la
   documentation du prestataire le jour du branchement. */
function verifierSignature(entetes, corpsBrut) {
    const secret = process.env.FEDAPAY_WEBHOOK_SECRET;
    if (!secret) return false;
    const recu = String(
        (entetes && (entetes['x-fedapay-signature'] || entetes['X-FEDAPAY-SIGNATURE'])) || ''
    );
    if (!recu) return false;
    const attendu = crypto.createHmac('sha256', secret)
        .update(corpsBrut || Buffer.from(''))
        .digest('hex');
    try {
        return crypto.timingSafeEqual(Buffer.from(recu), Buffer.from(attendu));
    } catch (e) {
        return false;   /* longueurs différentes */
    }
}

module.exports = { estConfigure, creerPaiement, verifierSignature, baseApi };
