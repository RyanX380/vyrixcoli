/* ============================================================
   VyRixcoli - notifications externes (e-mail)
   ------------------------------------------------------------
   Envoi d'e-mails transactionnels via Resend (API HTTP).

   Variables d'environnement :
   - RESEND_API_KEY       clé API Resend (sans elle, rien n'est envoyé)
   - EMAIL_EXPEDITEUR     adresse d'envoi (domaine vérifié chez Resend)
   - EMAIL_NOM_EXPEDITEUR nom affiché (défaut : VyRixcoli)
   - EMAIL_ADMIN          destinataire des messages de contact
                          (défaut : EMAIL_EXPEDITEUR)
   - RESEND_API_BASE      utile pour les tests (défaut : https://api.resend.com)

   Un échec d'envoi ne doit jamais faire échouer l'action de
   l'utilisateur : la fonction renvoie toujours un objet { ok }.
   ============================================================ */

'use strict';

async function envoyerEmail(options) {
    const o = options || {};
    const cle = process.env.RESEND_API_KEY;
    const expediteur = process.env.EMAIL_EXPEDITEUR;
    const destinataire = o.destinataire;

    if (!cle || !expediteur || !destinataire) {
        console.log('[email] non envoyé (fournisseur non configuré) →',
            destinataire || '(aucun)', o.sujet || '');
        return { ok: false, raison: 'non-configure' };
    }

    const base = (process.env.RESEND_API_BASE || 'https://api.resend.com').replace(/\/+$/, '');
    const corps = {
        from: (process.env.EMAIL_NOM_EXPEDITEUR || 'VyRixcoli') + ' <' + expediteur + '>',
        to: [destinataire],
        subject: o.sujet || 'Message de VyRixcoli',
        text: o.texte || ''
    };
    if (o.html) corps.html = o.html;

    try {
        const r = await fetch(base + '/emails', {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + cle,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(corps)
        });
        const donnees = await r.json().catch(() => ({}));
        if (!r.ok) {
            console.error('[email] refusé :', r.status, donnees.message || '');
            return { ok: false, raison: 'refus', statut: r.status };
        }
        return { ok: true, id: donnees.id };
    } catch (e) {
        console.error('[email] erreur réseau :', e.message);
        return { ok: false, raison: 'reseau' };
    }
}

/* Adresse qui reçoit les messages du formulaire de contact. */
function destinataireAdmin() {
    return process.env.EMAIL_ADMIN || process.env.EMAIL_EXPEDITEUR || null;
}

module.exports = { envoyerEmail, destinataireAdmin };
