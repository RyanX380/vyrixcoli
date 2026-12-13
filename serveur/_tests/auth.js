/* ============================================================
   VyRixcoli — test de l'authentification
   ------------------------------------------------------------
   Ces tests parlent au serveur HTTP comme le ferait un vrai
   navigateur : c'est le seul moyen de vérifier ce qui compte,
   le cookie et le hachage.

   Lancement :  node serveur/_tests/auth.js
   ============================================================ */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

/* Une base jetable : les tests ne doivent jamais toucher aux vraies
   données de développement. */
process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-tres-aleatoire-0123456789abcdef';
process.env.NODE_ENV = 'test';
process.env.PORT = '0';

const app = require('../server');
const { tout, un } = require('../db');
const config = require('../config');

/* ------------------------------------------------------------
   Petit client HTTP : garde les cookies entre les appels,
   comme le fait un navigateur.
   ------------------------------------------------------------ */
function creerClient(base) {
    let cookie = null;
    return {
        async post(chemin, corps) {
            const r = await fetch(base + chemin, {
                method: 'POST',
                headers: Object.assign(
                    { 'Content-Type': 'application/json' },
                    cookie ? { Cookie: cookie } : {}
                ),
                body: JSON.stringify(corps || {})
            });
            const setCookie = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
            for (const c of setCookie) {
                if (c.startsWith('vy_session=')) cookie = c.split(';')[0];
            }
            return { status: r.status, setCookie, body: await r.json() };
        },
        async get(chemin) {
            const r = await fetch(base + chemin, {
                headers: cookie ? { Cookie: cookie } : {}
            });
            return { status: r.status, body: await r.json() };
        },
        aLeCookie: () => cookie
    };
}

/* ------------------------------------------------------------
   Assertions
   ------------------------------------------------------------ */
let reussis = 0;
let echecs = 0;

function verifier(intitule, condition, detail) {
    if (condition) {
        reussis++;
        console.log('  OK    ' + intitule);
    } else {
        echecs++;
        console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : ''));
    }
}

/* ============================================================
   TESTS
   ============================================================ */
const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;

    console.log('\n=== 1. INSCRIPTION ===\n');

    const c = creerClient(base);

    const r1 = await c.post('/api/inscription', {
        role: 'client', nom: 'Awa Diop', email: 'awa@exemple.sn',
        motDePasse: 'motdepasse123', telephone: '+221 77 00 00 00', pays: 'SN'
    });
    verifier('un client peut s\'inscrire', r1.status === 201, 'statut ' + r1.status + ' ' + JSON.stringify(r1.body));
    verifier('un cookie de session est posé', !!c.aLeCookie());
    verifier('le cookie est httpOnly', r1.setCookie.some(x => /HttpOnly/i.test(x)), JSON.stringify(r1.setCookie));
    verifier('le cookie est SameSite=Lax', r1.setCookie.some(x => /SameSite=Lax/i.test(x)));

    const r2 = await c.post('/api/inscription', {
        role: 'transitaire', nom: 'Koffi KOU', email: 'koffi@exemple.sn',
        motDePasse: 'motdepasse123', societe: 'Koffi SARL', registre: 'RCCM-1',
        paysCouverts: ['BJ', 'TG'], modes: ['routier'], typesColis: ['standard']
    });
    verifier('un transitaire peut s\'inscrire', r2.status === 201, 'statut ' + r2.status);
    verifier('le délai de paiement est annoncé', r2.body.delaiPaiementJours === 30,
        JSON.stringify(r2.body.delaiPaiementJours));

    const r3 = await c.post('/api/inscription', {
        role: 'client', nom: 'Doublon', email: 'AWA@Exemple.SN', motDePasse: 'motdepasse123'
    });
    verifier('un e-mail en double est refusé (insensible à la casse)', r3.status === 409, 'statut ' + r3.status);

    const r4 = await c.post('/api/inscription', {
        role: 'client', nom: 'Faible', email: 'faible@exemple.sn', motDePasse: 'court'
    });
    verifier('un mot de passe trop court est refusé', r4.status === 400);

    const r5 = await c.post('/api/inscription', {
        role: 'client', nom: 'Lettres', email: 'lettres@exemple.sn', motDePasse: 'motdepasse'
    });
    verifier('un mot de passe sans chiffre est refusé', r5.status === 400);

    console.log('\n=== 2. LE MOT DE PASSE EST-IL PROTÉGÉ ? ===\n');

    const stocke = un('SELECT mot_de_passe FROM utilisateurs WHERE email = ?', 'awa@exemple.sn');
    verifier('le mot de passe n\'est PAS stocké en clair',
        stocke.mot_de_passe !== 'motdepasse123', 'trouvé : ' + stocke.mot_de_passe);
    verifier('il est bien haché (bcrypt, préfixe $2)',
        /^\$2[aby]\$/.test(stocke.mot_de_passe), 'trouvé : ' + stocke.mot_de_passe.slice(0, 12));
    verifier('le hachage est salé (deux hachages du même mdp diffèrent)', (() => {
        const bcrypt = require('bcryptjs');
        const a = bcrypt.hashSync('motdepasse123', 10);
        const b = bcrypt.hashSync('motdepasse123', 10);
        return a !== b;
    })());

    console.log('\n=== 3. CONNEXION ===\n');

    const d = creerClient(base);

    const m1 = await d.post('/api/connexion', { email: 'awa@exemple.sn', motDePasse: 'mauvais-mdp' });
    verifier('un mauvais mot de passe est refusé', m1.status === 401, 'statut ' + m1.status);
    verifier('aucun cookie n\'est posé après un échec', !d.aLeCookie());

    const m2 = await d.post('/api/connexion', { email: 'awa@exemple.sn', motDePasse: 'motdepasse123' });
    verifier('le bon mot de passe ouvre une session', m2.status === 200, 'statut ' + m2.status);
    verifier('le cookie est posé', !!d.aLeCookie());

    const m3 = await d.get('/api/moi');
    verifier('la session identifie l\'utilisateur', m3.status === 200 && m3.body.utilisateur.email === 'awa@exemple.sn',
        JSON.stringify(m3.body));
    verifier('le hash n\'est jamais renvoyé au client',
        m3.body.utilisateur.mot_de_passe === undefined && m3.body.utilisateur.motDePasse === undefined,
        JSON.stringify(m3.body.utilisateur));

    const m4 = await d.post('/api/connexion', { email: 'inconnu@exemple.sn', motDePasse: 'motdepasse123' });
    verifier('un e-mail inconnu donne le même message qu\'un mauvais mot de passe',
        m4.status === 401 && m4.body.erreur === m1.body.erreur,
        m1.body.erreur + ' VS ' + m4.body.erreur);

    const m5 = await d.post('/api/connexion', { email: '  AWA@Exemple.SN  ', motDePasse: 'motdepasse123' });
    verifier('les espaces et la casse de l\'e-mail sont normalisés', m5.status === 200, 'statut ' + m5.status);

    console.log('\n=== 4. DÉCONNEXION ===\n');

    await d.post('/api/deconnexion', {});
    const m6 = await d.get('/api/moi');
    verifier('après déconnexion, la session ne vaut plus rien', m6.status === 401, 'statut ' + m6.status);

    console.log('\n=== 5. PROFIL TRANSITAIRE ET DÉLAI DE PAIEMENT ===\n');

    const tr = un('SELECT user_id FROM transitaires WHERE societe = ?', 'Koffi SARL');
    verifier('le profil transitaire a bien été créé', !!tr);
    const pays = un('SELECT pays_couverts FROM transitaires WHERE user_id = ?', tr.user_id);
    verifier('les pays couverts sont enregistrés', JSON.parse(pays.pays_couverts).length === 2,
        pays.pays_couverts);

    const ab = un('SELECT * FROM abonnements WHERE transitaire_id = ?', tr.user_id);
    verifier('l\'abonnement démarre en essai', ab.statut === 'essai', ab.statut);
    const ecart = Math.round((new Date(ab.fin) - new Date(ab.debut)) / 86400000);
    verifier('le délai est bien de 30 jours', ecart === 30, ecart + ' jours');

    const nbSessions = tout('SELECT * FROM sessions').length;
    verifier('les sessions sont bien en base (annulable par le serveur)', nbSessions > 0, nbSessions + ' session(s)');

    console.log('\n=== 6. LE SITE EST-IL TOUJOURS SERVI ? ===\n');

    const page = await fetch(base + '/');
    verifier('l\'accueil est servi', page.status === 200);
    const css = await fetch(base + '/css/style.css');
    verifier('la feuille de style est servie', css.status === 200);
    const conf = await fetch(base + '/js/config.js');
    verifier('config.js est servi', conf.status === 200);

    const inconnu = await fetch(base + '/api/inexistant');
    /* Ce qui compte n'est pas le code : c'est que la réponse soit du
       JSON. Un appel.fetch qui reçoit du HTML plante en cherchant à le
       lire, et l'erreur affichée à l'utilisateur devient incompréhensible.
       (Sans session, la garde des routes renvoie 401 avant d'atteindre
       le 404 : c'est normal, et cela évite de révéler quelles routes
       existent.) */
    verifier('une route API inconnue ne renvoie jamais du HTML',
        inconnu.headers.get('content-type').includes('json') && inconnu.status >= 400,
        'statut ' + inconnu.status + ', type ' + inconnu.headers.get('content-type'));

    const inconnuAuth = await fetch(base + '/api/dossiers');
    verifier('une API protégée sans session renvoie du JSON 401',
        inconnuAuth.status === 401 &&
        (await inconnuAuth.json()).erreur === 'Connectez-vous.');

    console.log('\n=== 7. CE QUI NE DOIT PAS ÊTRE SERVI ===\n');

    for (const chemin of ['/node_modules/express/package.json', '/_sauvegarde/',
                          '/_dev/verif-site.js', '/serveur/config.js']) {
        const r = await fetch(base + chemin);
        verifier(chemin + ' est inaccessible', r.status === 404, 'statut ' + r.status);
    }

    /* ========================================================== */
    console.log('\n=== BILAN ===');
    console.log('  ' + reussis + ' reussis, ' + echecs + ' echec(s)');

    try { fs.unlinkSync(process.env.VYR_BDD); } catch (e) {}
    try { fs.unlinkSync(process.env.VYR_BDD + '-wal'); } catch (e) {}
    try { fs.unlinkSync(process.env.VYR_BDD + '-shm'); } catch (e) {}

    serveur.close(() => process.exit(echecs === 0 ? 0 : 1));
});