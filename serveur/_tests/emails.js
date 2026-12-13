/* ============================================================
   VyRixcoli — test des e-mails (Resend)
   ------------------------------------------------------------
   Un faux serveur Resend est lancé sur une portée locale : il
   enregistre les e-mails au lieu de les envoyer. On vérifie :

   - la demande de réinitialisation (lien avec jeton, 1 heure) ;
   - la même réponse pour une adresse inconnue, sans e-mail ;
   - le changement de mot de passe et la non-réutilisation du jeton ;
   - la notification de l'administrateur depuis le formulaire
     de contact.

   Lancement :  node serveur/_tests/emails.js
   ============================================================ */

'use strict';

const http = require('node:http');
const path = require('node:path');
const os = require('node:os');

process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-emails-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';
process.env.VYR_URL_PUBLIQUE = 'https://site.test';
process.env.EMAIL_EXPEDITEUR = 'no-reply@test.local';
process.env.EMAIL_ADMIN = 'admin@test.local';
process.env.RESEND_API_KEY = 'cle-de-test';

const app = require('../server');

let reussis = 0, echecs = 0;
function verifier(intitule, condition, detail) {
    if (condition) { reussis++; console.log('  OK    ' + intitule); }
    else { echecs++; console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : '')); }
}

function client(base) {
    let cookie = null;
    const faire = async (methode, chemin, corps) => {
        const r = await fetch(base + chemin, {
            method: methode,
            headers: Object.assign({ 'Content-Type': 'application/json' },
                                   cookie ? { Cookie: cookie } : {}),
            body: corps ? JSON.stringify(corps) : undefined
        });
        for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) {
            if (c.startsWith('vy_session=')) cookie = c.split(';')[0];
        }
        return { status: r.status, body: await r.json() };
    };
    return { post: (c, b) => faire('POST', c, b) };
}

/* ---------- Faux serveur Resend ---------- */
const recus = [];
const fauxResend = http.createServer((req, res) => {
    let corps = '';
    req.on('data', c => { corps += c; });
    req.on('end', () => {
        let json = {};
        try { json = JSON.parse(corps || '{}'); } catch (e) { /* corps vide */ }
        recus.push({ url: req.url, auth: req.headers.authorization, corps: json });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: 'email-test-' + recus.length }));
    });
});

fauxResend.listen(0, '127.0.0.1', () => {
    /* notifications-externes.js lit cette adresse au moment de l'envoi. */
    process.env.RESEND_API_BASE = 'http://127.0.0.1:' + fauxResend.address().port;

    const serveur = app.listen(0, '127.0.0.1', async () => {
        const base = 'http://127.0.0.1:' + serveur.address().port;
        const c = client(base);

        console.log('\n=== 1. INSCRIPTION ===\n');

        const insc = await c.post('/api/inscription', {
            role: 'client', nom: 'Awa Test', email: 'awa-reinit@test.local',
            motDePasse: 'ancien1234'
        });
        verifier('compte créé', insc.status === 201, 'statut ' + insc.status);

        console.log('\n=== 2. DEMANDE DE RÉINITIALISATION ===\n');

        const oubli = await c.post('/api/mot-de-passe/oublie', { email: 'awa-reinit@test.local' });
        verifier('demande acceptée', oubli.status === 200 && oubli.body.ok === true);
        verifier('un e-mail est parti', recus.length === 1, String(recus.length));

        const mail = recus[0] || { corps: {} };
        verifier('destinataire correct', (mail.corps.to || [])[0] === 'awa-reinit@test.local',
            JSON.stringify(mail.corps.to));
        verifier('clé API transmise', mail.auth === 'Bearer cle-de-test', String(mail.auth));

        const texte = mail.corps.text || '';
        const m = texte.match(/https:\/\/site\.test\/pages\/reinitialiser\.html\?jeton=([0-9a-f]{64})/);
        verifier('lien avec jeton présent', !!m);
        const jeton = m ? m[1] : '';

        const inconnu = await c.post('/api/mot-de-passe/oublie', { email: 'personne@test.local' });
        verifier('adresse inconnue : même réponse',
            inconnu.status === 200 && inconnu.body.message === oubli.body.message);
        verifier('adresse inconnue : aucun e-mail', recus.length === 1, String(recus.length));

        console.log('\n=== 3. NOUVEAU MOT DE PASSE ===\n');

        const faible = await c.post('/api/mot-de-passe/reinitialiser', { jeton, nouveau: 'court' });
        verifier('mot de passe faible refusé', faible.status === 400, 'statut ' + faible.status);

        const fauxJeton = await c.post('/api/mot-de-passe/reinitialiser',
            { jeton: 'a'.repeat(64), nouveau: 'nouveau1234' });
        verifier('jeton inconnu refusé', fauxJeton.status === 400, 'statut ' + fauxJeton.status);

        const reinit = await c.post('/api/mot-de-passe/reinitialiser',
            { jeton, nouveau: 'nouveau1234' });
        verifier('réinitialisation acceptée', reinit.status === 200, JSON.stringify(reinit.body));

        const ancien = await client(base).post('/api/connexion',
            { email: 'awa-reinit@test.local', motDePasse: 'ancien1234' });
        verifier('ancien mot de passe refusé', ancien.status === 401, 'statut ' + ancien.status);

        const nouveau = await client(base).post('/api/connexion',
            { email: 'awa-reinit@test.local', motDePasse: 'nouveau1234' });
        verifier('nouveau mot de passe accepté', nouveau.status === 200, 'statut ' + nouveau.status);

        const rejoue = await c.post('/api/mot-de-passe/reinitialiser',
            { jeton, nouveau: 'encore1234' });
        verifier('jeton non réutilisable', rejoue.status === 400, 'statut ' + rejoue.status);

        console.log('\n=== 4. CONTACT → E-MAIL ADMIN ===\n');

        const avant = recus.length;
        const contact = await c.post('/api/contact', {
            nom: 'Awa', email: 'awa@exemple.com', sujet: 'Question', message: 'Bonjour.'
        });
        verifier('message enregistré', contact.status === 201, 'statut ' + contact.status);
        verifier('notification admin envoyée', recus.length === avant + 1, String(recus.length));
        const mailAdmin = recus[recus.length - 1] || { corps: {} };
        verifier('destinataire admin', (mailAdmin.corps.to || [])[0] === 'admin@test.local',
            JSON.stringify(mailAdmin.corps.to));

        console.log('\n=== BILAN ===\n  ' + reussis + ' reussis, ' + echecs + ' echec(s)');
        serveur.close();
        fauxResend.close();
        process.exit(echecs ? 1 : 0);
    });
});
