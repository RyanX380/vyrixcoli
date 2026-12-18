/* ============================================================
   VyRixcoli - test de la couche de paiement
   ------------------------------------------------------------
   Un faux prestataire FedaPay est lancé en local : il reçoit la
   création de transaction, et on simule ses webhooks signés.

   Vérifie :
   - la création de transaction quand le prestataire est configuré ;
   - le refus d'un webhook mal signé ;
   - l'activation de l'abonnement sur un webhook approuvé ;
   - la trace d'un échec de paiement.

   Lancement :  node serveur/_tests/paiement-externe.js
   ============================================================ */

'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const path = require('node:path');
const os = require('node:os');

process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-paie-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';
process.env.FEDAPAY_SECRET_KEY = 'cle-de-test';
process.env.FEDAPAY_WEBHOOK_SECRET = 'secret-webhook';
process.env.VYR_URL_PUBLIQUE = 'https://site.test';

const { un } = require('../db');
const app = require('../server');

let reussis = 0, echecs = 0;
function verifier(intitule, condition, detail) {
    if (condition) { reussis++; console.log('  OK    ' + intitule); }
    else { echecs++; console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : '')); }
}

function client(base) {
    let cookie = null;
    return {
        post: async (chemin, corps) => {
            const r = await fetch(base + chemin, {
                method: 'POST',
                headers: Object.assign({ 'Content-Type': 'application/json' },
                                       cookie ? { Cookie: cookie } : {}),
                body: corps ? JSON.stringify(corps) : undefined
            });
            for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) {
                if (c.startsWith('vy_session=')) cookie = c.split(';')[0];
            }
            return { status: r.status, body: await r.json() };
        }
    };
}

/* ---------- Faux prestataire ---------- */
let compteur = 0;
const recus = [];
const faux = http.createServer((req, res) => {
    let corps = '';
    req.on('data', c => { corps += c; });
    req.on('end', () => {
        recus.push({ url: req.url, auth: req.headers.authorization, corps: JSON.parse(corps || '{}') });
        compteur++;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            'v1/transaction': { id: 'trx_test_' + compteur, payment_url: 'https://pay.test/trx_' + compteur }
        }));
    });
});

faux.listen(0, '127.0.0.1', () => {
    process.env.FEDAPAY_API_BASE = 'http://127.0.0.1:' + faux.address().port + '/v1';

    const serveur = app.listen(0, '127.0.0.1', async () => {
        const base = 'http://127.0.0.1:' + serveur.address().port;
        const c = client(base);

        console.log('\n=== 1. CRÉATION DE LA TRANSACTION ===\n');

        const tr = await c.post('/api/inscription', {
            role: 'transitaire', nom: 'Trans Paiement', email: 'tr-paie@test.local',
            motDePasse: 'motdepasse1', societe: 'Paie Transit'
        });
        verifier('transitaire créé', tr.status === 201, 'statut ' + tr.status);

        const init = await c.post('/api/paiement/initier', {
            mode: 'momo', telephone: '+229 01 00 00 00'
        });
        verifier('paiement initié', init.status === 200, JSON.stringify(init.body));
        verifier('la référence est celle du prestataire',
            init.body.reference === 'trx_test_1', String(init.body.reference));
        verifier('adresse de paiement renvoyée',
            init.body.urlPaiement === 'https://pay.test/trx_1', String(init.body.urlPaiement));
        verifier('le prestataire a été appelé', recus.length === 1);
        verifier('la clé API est transmise', recus[0].auth === 'Bearer cle-de-test');
        verifier('le montant serveur est envoyé', recus[0].corps.amount === 5000,
            String(recus[0].corps.amount));

        console.log('\n=== 2. WEBHOOK ===\n');

        const corpsApprouve = JSON.stringify({
            name: 'transaction.approved',
            entity: { transaction: { id: 'trx_test_1', status: 'approved' } }
        });
        const signature = (corps) => crypto.createHmac('sha256', 'secret-webhook')
            .update(corps).digest('hex');
        const envoyerWebhook = (corps, sig) => fetch(base + '/api/paiement/webhook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-fedapay-signature': sig },
            body: corps
        });

        const malSigne = await envoyerWebhook(corpsApprouve, 'fausse-signature');
        verifier('signature invalide refusée', malSigne.status === 401, 'statut ' + malSigne.status);

        const approuve = await envoyerWebhook(corpsApprouve, signature(corpsApprouve));
        verifier('webhook approuvé accepté', approuve.status === 200, 'statut ' + approuve.status);

        const paiement = un("SELECT * FROM paiements WHERE reference = 'trx_test_1'");
        verifier('paiement marqué réussi', paiement && paiement.statut === 'reussi',
            paiement && paiement.statut);
        const ab = un('SELECT * FROM abonnements WHERE transitaire_id = ?', paiement.transitaire_id);
        verifier('abonnement activé', ab && ab.statut === 'actif', ab && ab.statut);
        verifier('le transitaire est notifié',
            !!un("SELECT id FROM notifications WHERE user_id = ? AND type = 'abonnement'",
                paiement.transitaire_id));

        const doublon = await envoyerWebhook(corpsApprouve, signature(corpsApprouve));
        verifier('webhook rejoué sans effet', doublon.status === 200 &&
            (await doublon.json()).deja === true);

        console.log('\n=== 3. ÉCHEC ===\n');

        const init2 = await c.post('/api/paiement/initier', { mode: 'momo', telephone: '+229 01 00 00 00' });
        const ref2 = init2.body.reference;
        const corpsRefuse = JSON.stringify({
            name: 'transaction.declined',
            entity: { transaction: { id: ref2, status: 'declined' } }
        });
        const refuse = await envoyerWebhook(corpsRefuse, signature(corpsRefuse));
        verifier('webhook de refus accepté', refuse.status === 200, 'statut ' + refuse.status);
        verifier('paiement marqué échoué',
            un('SELECT statut FROM paiements WHERE reference = ?', ref2).statut === 'echoue');

        console.log('\n=== BILAN ===\n  ' + reussis + ' reussis, ' + echecs + ' echec(s)');
        serveur.close();
        faux.close();
        process.exit(echecs ? 1 : 0);
    });
});
