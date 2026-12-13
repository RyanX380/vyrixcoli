/* Test des routes de paiement avec serveur embarqué.
   Insère un transitaire directement en base (avec vrai hash bcrypt),
   puis teste les routes de paiement (initier, confirmer, historique, statut).
*/

const http = require('node:http');
/* bcryptjs vit dans serveur/node_modules : on le résout de là
   plutôt que d'installer un second node_modules à la racine. */
const bcrypt = require(require.resolve('bcryptjs', { paths: [__dirname + '/../serveur'] }));
const app = require('../serveur/server.js');
const { executer } = require('../serveur/db');
app.listen(3000, '127.0.0.1', () => {
    console.log('  serveur test sur 127.0.0.1:3000');
});

function req(chemin, options = {}) {
    return new Promise((resolve, reject) => {
        const o = {
            hostname: '127.0.0.1', port: 3000, path: chemin, method: options.methode || 'GET',
            headers: Object.assign({}, options.headers || {})
        };
        if (options.corps) {
            o.headers['Content-Type'] = 'application/json';
            o.headers['Content-Length'] = Buffer.byteLength(JSON.stringify(options.corps));
        }
        const r = http.request(o, resp => {
            let data = '';
            resp.on('data', c => data += c);
            resp.on('end', () => {
                let json = null;
                try { json = JSON.parse(data); } catch (e) {}
                resolve({ statut: resp.statusCode, headers: resp.headers, corps: data, json });
            });
        });
        r.on('error', e => reject(e));
        if (options.corps) r.write(JSON.stringify(options.corps));
        r.end();
    });
}

let cookieJar = {};
function ajouterCookie(cookieStr) {
    if (!cookieStr) return;
    const liste = Array.isArray(cookieStr) ? cookieStr : [cookieStr];
    for (const part of liste) {
        const kv = part.split(';')[0].trim();
        const idx = kv.indexOf('=');
        if (idx > 0) cookieJar[kv.slice(0, idx)] = kv.slice(idx + 1);
    }
}
function headerCookie() {
    const c = [];
    for (const k in cookieJar) c.push(k + '=' + cookieJar[k]);
    return c.join('; ');
}

(async () => {
    console.log('=== TEST DES ROUTES DE PAIEMENT (serveur embarqué) ===\n');

    /* Attendre que le serveur soit prêt */
    for (let i = 0; i < 20; i++) {
        try {
            await req('/', { methode: 'GET' });
            break;
        } catch (e) { await new Promise(r => setTimeout(r, 500)); }
    }
    console.log('  serveur joignable');

    /* --- Insérer un transitaire directement en base --- */
    const email = 'tara.verif2@vif.sn';
    const motDePasse = 'motdepasse123';
    const motDePasseHash = bcrypt.hashSync(motDePasse, 10);
    const id = 'tr_test_' + Date.now().toString(36);
    executer(
        `INSERT INTO utilisateurs (id, role, nom, email, telephone, pays, mot_de_passe)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, 'transitaire', 'Tara Test', email, '', 'SN', motDePasseHash
    );
    executer(
        `INSERT INTO transitaires (user_id, societe, registre, pays_couverts, modes, types_colis, specialites)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, 'Tara Test SARL', '', '["SN"]', '[]', '[]', '[]'
    );
    executer(
        `INSERT INTO abonnements (transitaire_id, statut, debut, fin)
         VALUES (?, 'essai', date('now'), date('now', '+30 days'))`,
        id
    );
    console.log('  transitaire créé en base :', id, email);

    /* Connexion */
    console.log('\n1. Connexion transitaire...');
    const r1 = await req('/api/connexion', {
        methode: 'POST',
        corps: { email, motDePasse }
    });
    console.log('   statut:', r1.statut, r1.json.erreur || r1.json.utilisateur && r1.json.utilisateur.id);
    ajouterCookie(r1.headers['set-cookie']);
    if (r1.statut !== 200) { console.log('   ECHEC connexion, arrêt.'); process.exit(1); }

    /* Prestataires */
    console.log('\n2. GET /api/paiement/prestataires');
    const r2 = await req('/api/paiement/prestataires', { methode: 'GET', headers: { Cookie: headerCookie() } });
    console.log('   statut:', r2.statut, JSON.stringify(r2.json));

    /* Statut abonnement */
    console.log('\n3. GET /api/abonnement/statut');
    const r3 = await req('/api/abonnement/statut', { methode: 'GET', headers: { Cookie: headerCookie() } });
    console.log('   statut:', r3.statut, JSON.stringify(r3.json));

    /* Initier paiement */
    console.log('\n4. POST /api/paiement/initier');
    const r4 = await req('/api/paiement/initier', {
        methode: 'POST', headers: { Cookie: headerCookie() },
        corps: { montant: 5000, devise: 'FCFA', mode: 'orange', telephone: '0123456789' }
    });
    console.log('   statut:', r4.statut, JSON.stringify(r4.json));
    const idPaiement = r4.json && r4.json.id;

    /* Confirmer paiement */
    console.log('\n5. POST /api/paiement/confirmer');
    const r5 = await req('/api/paiement/confirmer', {
        methode: 'POST', headers: { Cookie: headerCookie() },
        corps: { id: idPaiement }
    });
    console.log('   statut:', r5.statut, JSON.stringify(r5.json));

    /* Statut après confirmation */
    console.log('\n6. GET /api/abonnement/statut');
    const r6 = await req('/api/abonnement/statut', { methode: 'GET', headers: { Cookie: headerCookie() } });
    console.log('   statut:', r6.statut, JSON.stringify(r6.json));

    /* Historique */
    console.log('\n7. GET /api/paiement/historique');
    const r7 = await req('/api/paiement/historique', { methode: 'GET', headers: { Cookie: headerCookie() } });
    console.log('   statut:', r7.statut, JSON.stringify(r7.json));

    /* Double confirmation (doit échouer) */
    console.log('\n8. POST /api/paiement/confirmer (double)');
    const r8 = await req('/api/paiement/confirmer', {
        methode: 'POST', headers: { Cookie: headerCookie() },
        corps: { id: idPaiement }
    });
    console.log('   statut:', r8.statut, JSON.stringify(r8.json));

    console.log('\n=== TEST TERMINÉ ===');
    process.exit(0);
})().catch(e => { console.error('ERREUR :', e.message); process.exit(1); });
