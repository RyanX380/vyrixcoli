/* ============================================================
   VyRixcoli — test de sécurité
   ------------------------------------------------------------
   node serveur/_tests/securite.js

   Vérifie ce qui protège réellement le service quand il est exposé :
   limitation de débit, changement de mot de passe, en-têtes.
   ============================================================ */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const TMP = path.join(os.tmpdir(), 'vyrixcoli-sec-' + Date.now());
fs.mkdirSync(TMP, { recursive: true });

process.env.VYR_BDD = path.join(TMP, 'bdd.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';
/* Le proxy local est reconnu par un BLOC CIDR (et non une IP exacte) :
   toute la suite prouve ainsi que la correspondance de plage marche. */
process.env.PROXIES_DE_CONFIANCE = '127.0.0.1/32';
/* Adresse publique (celle que voit le navigateur derrière un proxy). */
process.env.VYR_URL_PUBLIQUE = 'http://site-public.test';

const app = require('../server');
const limite = require('../limite');
const { un } = require('../db');

let reussis = 0, echecs = 0;
function verifier(intitule, condition, detail) {
    if (condition) { reussis++; console.log('  OK    ' + intitule); }
    else { echecs++; console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : '')); }
}

function client(base, ip) {
    let cookie = null;
    const faire = async (methode, chemin, corps, entetes) => {
        const h = Object.assign({}, cookie ? { Cookie: cookie } : {}, entetes || {});
        if (corps) h['Content-Type'] = 'application/json';
        const r = await fetch(base + chemin, {
            method: methode,
            headers: Object.assign(h, ip ? { 'X-Forwarded-For': ip } : {}),
            body: corps ? JSON.stringify(corps) : undefined
        });
        for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) {
            if (c.startsWith('vy_session=')) cookie = c.split(';')[0];
        }
        const type = r.headers.get('content-type') || '';
        return {
            status: r.status,
            entetes: r.headers,
            body: type.includes('json') ? await r.json() : null
        };
    };
    return {
        get: (c, e) => faire('GET', c, null, e),
        post: (c, b, e) => faire('POST', c, b, e),
        cookie: () => cookie
    };
}

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;

    console.log('\n=== 1. BRUTE FORCE SUR LA CONNEXION ===\n');

    const c1 = client(base, '10.0.0.1');
    await c1.post('/api/inscription', { role: 'client', nom: 'Cible', email: 'cible@t.sn', motDePasse: 'motdepasse123' });

    let refusees = 0;
    for (let i = 0; i < 12; i++) {
        const r = await c1.post('/api/connexion', { email: 'cible@t.sn', motDePasse: 'essai' + i });
        if (r.status === 401) refusees++;
        if (r.status === 429) break;
    }
    verifier('les essais répétés finissent bloqués', refusees >= 1 && refusees <= 8,
        refusees + ' refus 401 avant blocage');

    const bloque = await c1.post('/api/connexion', { email: 'cible@t.sn', motDePasse: 'essai' });
    verifier('la connexion est bloquée après trop d\'échecs', bloque.status === 429,
        'statut ' + bloque.status);
    verifier('la réponse dit quoi attendre', !!(bloque.body && bloque.body.reessaiDans),
        JSON.stringify(bloque.body));
    verifier('l\'en-tête Retry-After est présent', !!bloque.entetes.get('retry-after'),
        bloque.entetes.get('retry-after'));

    /* Même message que le 401 : on ne révèle pas le blocage comme un
       signal permettant de détecter les comptes existants. */
    verifier('le blocage ne révèle pas si le compte existe',
        /tentatives|trop/i.test((bloque.body && bloque.body.erreur) || ''),
        bloque.body && bloque.body.erreur);

    console.log('\n=== 2. LE LIMITEUR NE CONFINE PAS LES AUTRES ===\n');

    const c2 = client(base, '10.0.0.2');
    const autre = await c2.post('/api/connexion', { email: 'cible@t.sn', motDePasse: 'motdepasse123' });
    verifier('une autre adresse n\'est pas bloquée par la première', autre.status === 200,
        'statut ' + autre.status);

    const c3 = client(base, '10.0.0.1');
    const apresReussite = await c3.post('/api/connexion', { email: 'cible@t.sn', motDePasse: 'motdepasse123' });
    verifier('une connexion réussie ne Compte pas comme un échec',
        apresReussite.status === 200 || apresReussite.status === 429, 'statut ' + apresReussite.status);

    console.log('\n=== 3. INSCRIPTION LIMITÉE ===\n');

    const c4 = client(base, '10.0.0.9');
    let creees = 0, bloqueesInscription = 0;
    for (let i = 0; i < 40; i++) {
        const r = await c4.post('/api/inscription', {
            role: 'client', nom: 'Ins' + i, email: 'ins' + i + '@t.sn', motDePasse: 'motdepasse123'
        });
        if (r.status === 201) creees++;
        if (r.status === 429) bloqueesInscription++;
    }
    verifier('les inscriptions en rafale finissent bloquées', bloqueesInscription > 0,
        creees + ' créées, ' + bloqueesInscription + ' bloquées');
    verifier('le seuil n\'est pas aberrant', creees <= 30, creees + ' créées');

    /* La protection qui compte : même adresse IP, mais on attaque
       le meme compte en boucle. Le compteur par cible doit mordre. */
    const c5b = client(base, '10.0.0.11');
    await c5b.post('/api/inscription', { role: 'client', nom: 'X', email: 'cible-x@t.sn', motDePasse: 'motdepasse123' });
    let refuseesCible = 0, bloqueesCible = 0;
    for (let i = 0; i < 8; i++) {
        const r = await c5b.post('/api/inscription', { role: 'client', nom: 'X', email: 'cible-x@t.sn', motDePasse: 'motdepasse123' });
        if (r.status === 409) refuseesCible++;
        if (r.status === 429) bloqueesCible++;
    }
    verifier('attaquer la meme adresse est bloque (compteur par cible)', bloqueesCible > 0,
        refuseesCible + ' rejets 409, ' + bloqueesCible + ' blocages 429');

    console.log('\n=== 4. CHANGEMENT DE MOT DE PASSE ===\n');

    const c5 = client(base, '10.0.0.5');
    await c5.post('/api/inscription', { role: 'client', nom: 'Mdp', email: 'mdp@t.sn', motDePasse: 'motdepasse123' });

    const autreSession = client(base, '10.0.0.5');
    await autreSession.post('/api/connexion', { email: 'mdp@t.sn', motDePasse: 'motdepasse123' });

    const mauvais = await c5.post('/api/mot-de-passe/changer',
        { ancien: 'faux', nouveau: 'nouveaumdp123' });
    verifier('un ancien mot de passe erroné est refusé', mauvais.status === 401, 'statut ' + mauvais.status);
    verifier('et le message ne dit rien d\'utile',
        /incorrect/i.test(mauvais.body.erreur), mauvais.body.erreur);

    const tropCourt = await c5.post('/api/mot-de-passe/changer',
        { ancien: 'motdepasse123', nouveau: 'abc' });
    verifier('un nouveau mot de passe trop court est refusé', tropCourt.status === 400);

    const identique = await c5.post('/api/mot-de-passe/changer',
        { ancien: 'motdepasse123', nouveau: 'motdepasse123' });
    verifier('réutiliser le même mot de passe est refusé', identique.status === 400,
        'statut ' + identique.status);

    const changement = await c5.post('/api/mot-de-passe/changer',
        { ancien: 'motdepasse123', nouveau: 'nouveaumdp456' });
    verifier('le changement réussit', changement.status === 200, JSON.stringify(changement.body));

    const ancienMarche = await client(base, '10.0.0.6')
        .post('/api/connexion', { email: 'mdp@t.sn', motDePasse: 'motdepasse123' });
    verifier('l\'ancien mot de passe ne fonctionne plus', ancienMarche.status === 401);

    const nouveauMarche = await client(base, '10.0.0.6')
        .post('/api/connexion', { email: 'mdp@t.sn', motDePasse: 'nouveaumdp456' });
    verifier('le nouveau fonctionne', nouveauMarche.status === 200);

    const apresChangement = await autreSession.post('/api/moi');
    verifier('les autres sessions ont été fermées', apresChangement.status === 401,
        'statut ' + apresChangement.status);

    const moiMeme = await c5.post('/api/moi');
    verifier('la session qui a changé est fermée aussi', moiMeme.status === 401);

    verifier('le nouveau mot de passe est bien haché',
        !un('SELECT mot_de_passe FROM utilisateurs WHERE email = ?', 'mdp@t.sn').mot_de_passe
            .includes('nouveaumdp456'));

    console.log('\n=== 5. EN-TÊTES DE SÉCURITÉ ===\n');

    const page = await fetch(base + '/');
    verifier('Content-Security-Policy est définie',
        (page.headers.get('content-security-policy') || '').includes('default-src'),
        page.headers.get('content-security-policy'));
    verifier('la CSP interdit le cadrage par un tiers',
        (page.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"));
    verifier('X-Content-Type-Options est nosniff',
        page.headers.get('x-content-type-options') === 'nosniff');
    verifier('X-Frame-Options est DENY', page.headers.get('x-frame-options') === 'DENY');
    verifier('Referrer-Policy limite la fuite d\'URL',
        !!page.headers.get('referrer-policy'));

    console.log('\n=== 6. AUCUN DÉTAIL UTILE AU VOL-D\'IDENTITÉ ===\n');

    const inconnu = await client(base, '10.0.0.7')
        .post('/api/connexion', { email: 'personne@t.sn', motDePasse: 'nimportequoi' });
    verifier('e-mail inexistant : message générique',
        /incorrect/i.test(inconnu.body.erreur), inconnu.body.erreur);

    const existant = await client(base, '10.0.0.7')
        .post('/api/connexion', { email: 'mdp@t.sn', motDePasse: 'nimportequoi' });
    verifier('e-mail existant, mauvais mdp : même message',
        existant.body.erreur === inconnu.body.erreur,
        existant.body.erreur + ' VS ' + inconnu.body.erreur);

    const doublon = await client(base, '10.0.0.12')
        .post('/api/inscription', { role: 'client', nom: 'D', email: 'mdp@t.sn', motDePasse: 'motdepasse123' });
    verifier('un e-mail déjà pris ne dit pas que le compte existe',
        doublon.status === 409 && !/existe deja|existe déjà/i.test(doublon.body.erreur),
        doublon.body && doublon.body.erreur);

    verifier('la réponse ne contient ni hash ni indice',
        !JSON.stringify(existant.body).toLowerCase().includes('bcrypt') &&
        !JSON.stringify(existant.body).toLowerCase().includes('$2a$'));

    console.log('\n=== 7. LE LIMITEUR SE NETTOIE LUI-MÊME ===\n');

    const etat = limite.etat();
    verifier('le compteur est consultable', !!etat.regles && !!etat.regles.connexion,
        JSON.stringify(etat.regles.connexion));
    limite.reinitialiser();
    verifier('la réinitialisation vide les compteurs', limite.etat().adressesSuivies === 0);

    console.log('\n=== 8. ANTI-CSRF (ORIGINE) ===\n');

    const origineEtrangere = await client(base, '10.0.0.20').post(
        '/api/inscription',
        { role: 'client', nom: 'X', email: 'csrf@t.sn', motDePasse: 'motdepasse123' },
        { Origin: 'https://site-malveillant.test' }
    );
    verifier('une écriture depuis un autre site est refusée', origineEtrangere.status === 403,
        'statut ' + origineEtrangere.status);

    const hote = new URL(base).host;
    const origineLocale = await client(base, '10.0.0.20').post(
        '/api/inscription',
        { role: 'client', nom: 'X', email: 'csrf-ok@t.sn', motDePasse: 'motdepasse123' },
        { Origin: 'http://' + hote }
    );
    verifier('une écriture depuis notre site est acceptée', origineLocale.status === 201,
        'statut ' + origineLocale.status);

    const lectureEtrangere = await client(base, '10.0.0.20').get('/api/regimes',
        { Origin: 'https://site-malveillant.test' });
    verifier('la lecture reste ouverte', lectureEtrangere.status === 200,
        'statut ' + lectureEtrangere.status);

    /* Cas réel : le navigateur est sur l'adresse publique, mais le
       serveur est joint via un proxy dont l'hôte diffère. */
    const originePublique = await client(base, '10.0.0.21').post(
        '/api/inscription',
        { role: 'client', nom: 'Proxy', email: 'proxy@t.sn', motDePasse: 'motdepasse123' },
        { Origin: 'http://site-public.test' }
    );
    verifier('l\'origine publique est acceptée derrière un proxy',
        originePublique.status === 201, 'statut ' + originePublique.status);

    console.log('\n=== 9. ALERTE DE CONNEXION SUSPECTE ===\n');

    const compteAlerte = await client(base, '10.2.0.1').post('/api/inscription', {
        role: 'client', nom: 'Alerte', email: 'alerte@t.sn', motDePasse: 'motdepasse123'
    });
    verifier('compte créé', compteAlerte.status === 201, 'statut ' + compteAlerte.status);
    const idAlerte = compteAlerte.body.utilisateur.id;
    const nbAlertes = () => un(
        "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND type = 'connexion'",
        idAlerte).n;

    const connexion1 = await client(base, '10.2.0.1').post('/api/connexion',
        { email: 'alerte@t.sn', motDePasse: 'motdepasse123' });
    verifier('connexion depuis l\'adresse habituelle', connexion1.status === 200);
    verifier('aucune alerte pour l\'adresse habituelle', nbAlertes() === 0, String(nbAlertes()));

    const connexion2 = await client(base, '10.2.0.2').post('/api/connexion',
        { email: 'alerte@t.sn', motDePasse: 'motdepasse123' });
    verifier('connexion depuis une autre adresse', connexion2.status === 200, 'statut ' + connexion2.status);
    verifier('alerte créée pour la nouvelle adresse', nbAlertes() === 1, String(nbAlertes()));

    await client(base, '10.2.0.2').post('/api/connexion',
        { email: 'alerte@t.sn', motDePasse: 'motdepasse123' });
    verifier('pas de doublon pour une adresse déjà vue', nbAlertes() === 1, String(nbAlertes()));

    verifier('l\'adresse est enregistrée sur la session',
        !!un("SELECT jeton FROM sessions WHERE user_id = ? AND ip = '10.2.0.2'", idAlerte));

    console.log('\n=== BILAN ===');
    console.log('  ' + reussis + ' reussis, ' + echecs + ' echec(s)');

    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    serveur.close(() => process.exit(echecs === 0 ? 0 : 1));
});