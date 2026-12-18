/* ============================================================
   VyRixcoli - test des régimes douaniers
   ------------------------------------------------------------
   Vérifie la liste unique (codes, familles, intentions) et la route
   publique /api/regimes.

   Lancement :  node serveur/_tests/regimes.js
   ============================================================ */

'use strict';

const path = require('node:path');
const os = require('node:os');

process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-regimes-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';

const regimes = require('../regimes');
const { un, executer } = require('../db');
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
    return {
        get: (c) => faire('GET', c),
        post: (c, b) => faire('POST', c, b)
    };
}

console.log('\n=== 1. LISTE ===\n');

verifier('8 régimes', regimes.REGIMES.length === 8, String(regimes.REGIMES.length));
verifier('les codes sont uniques',
    new Set(regimes.REGIMES.map(r => r.code)).size === regimes.REGIMES.length);
verifier('IM4 est marqué courant', regimes.parCode('IM4') && regimes.parCode('IM4').courant === true);
verifier('lecture insensible à la casse', !!regimes.parCode('im8'));
verifier('code inconnu -> null', regimes.parCode('ZZ') === null);
verifier('chaque régime a une explication',
    regimes.REGIMES.every(r => r.explication && r.nom && r.exemple));

console.log('\n=== 2. INTENTIONS ===\n');

verifier('5 intentions', regimes.INTENTIONS.length === 5, String(regimes.INTENTIONS.length));
verifier('toutes pointent vers un régime existant',
    regimes.INTENTIONS.every(i => !!regimes.parCode(i.regime)));
verifier('défaut = je garde -> IM4', regimes.intentionVersRegime('garder') === 'IM4');
verifier('entrepôt -> IM7', regimes.intentionVersRegime('entrepot') === 'IM7');
verifier('intention inconnue -> IM4', regimes.intentionVersRegime('blabla') === 'IM4');

console.log('\n=== 3. ROUTE PUBLIQUE ===\n');

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;
    const r = await fetch(base + '/api/regimes');
    const j = await r.json();
    verifier('GET /api/regimes -> 200', r.status === 200, 'statut ' + r.status);
    verifier('8 régimes renvoyés', (j.regimes || []).length === 8);
    verifier('5 intentions renvoyées', (j.intentions || []).length === 5);
    verifier('défaut annoncé', j.intentionDefaut === 'garder');

    console.log('\n=== 4. RÉGIME D\'UN DOSSIER ===\n');

    const cli = client(base);
    const c = await cli.post('/api/inscription', {
        role: 'client', nom: 'Client Régime', email: 'client-regime@test.local',
        motDePasse: 'motdepasse1'
    });
    const clientId = c.body.utilisateur.id;

    const t1 = client(base);
    const r1 = await t1.post('/api/inscription', {
        role: 'transitaire', nom: 'Transitaire Un', email: 't1-regime@test.local',
        motDePasse: 'motdepasse1', societe: 'T1 Transit'
    });
    const t1Id = r1.body.utilisateur.id;

    const t2 = client(base);
    const r2 = await t2.post('/api/inscription', {
        role: 'transitaire', nom: 'Transitaire Deux', email: 't2-regime@test.local',
        motDePasse: 'motdepasse1', societe: 'T2 Transit'
    });

    executer("UPDATE transitaires SET statut_verification = 'verifie' WHERE user_id IN (?, ?)", t1Id, r2.body.utilisateur.id);

    const creation = await cli.post('/api/dossiers', {
        colis: { type: 'standard', intention: 'entrepot', paysOrigine: 'CN', paysDestination: 'BJ' },
        coordonnees: { ville: 'Cotonou' },
        transitaireId: t1Id
    });
    verifier('dossier créé', creation.status === 201, 'statut ' + creation.status);
    const dossier = creation.body.dossier || {};
    verifier('régime proposé selon l\'intention (IM7)', dossier.regime === 'IM7', String(dossier.regime));
    verifier('régime pas encore confirmé', !dossier.regimeConfirmeLe);
    verifier('l\'intention est conservée', (dossier.colis || {}).intention === 'entrepot');

    const creationFausse = await cli.post('/api/dossiers', {
        colis: { intention: 'nimportequoi' }
    });
    verifier('intention inconnue refusée', creationFausse.status === 400, 'statut ' + creationFausse.status);

    const parClient = await cli.post('/api/dossiers/' + dossier.id + '/regime', { code: 'IM4' });
    verifier('le client ne fixe pas le régime', parClient.status === 403, 'statut ' + parClient.status);

    /* Un transitaire étranger au dossier ne doit même pas le voir :
       403 (contrôle du régime) ou 404 (dossier introuvable pour lui)
       sont tous deux acceptables - l'essentiel est qu'il échoue. */
    const parAutre = await t2.post('/api/dossiers/' + dossier.id + '/regime', { code: 'IM4' });
    verifier('un autre transitaire ne fixe pas le régime',
        parAutre.status === 403 || parAutre.status === 404, 'statut ' + parAutre.status);

    const codeFaux = await t1.post('/api/dossiers/' + dossier.id + '/regime', { code: 'XX9' });
    verifier('code inconnu refusé', codeFaux.status === 400, 'statut ' + codeFaux.status);

    const confirme = await t1.post('/api/dossiers/' + dossier.id + '/regime', { code: 'IM7' });
    verifier('le transitaire en charge confirme', confirme.status === 200, 'statut ' + confirme.status);
    const d2 = confirme.body.dossier || {};
    verifier('régime enregistré', d2.regime === 'IM7');
    verifier('date de confirmation posée', !!d2.regimeConfirmeLe);
    verifier('historique complété',
        (d2.historique || []).some(l => /Régime IM7 confirmé/.test(l.texte || '')));
    verifier('le client est notifié',
        !!un("SELECT id FROM notifications WHERE user_id = ? AND type = 'regime'", clientId));

    console.log('\n=== 5. PIÈCES EXIGÉES ===\n');

    const piecesRoute = await fetch(base + '/api/pieces');
    const piecesJson = await piecesRoute.json();
    verifier('GET /api/pieces -> 200', piecesRoute.status === 200, 'statut ' + piecesRoute.status);
    verifier('6 types de marchandise', Object.keys(piecesJson.pieces || {}).length === 6);
    verifier('le type standard a 3 pièces obligatoires',
        ((piecesJson.pieces.standard || {}).documentsRequis || []).length === 3);

    const rappelClient = await cli.post('/api/dossiers/' + dossier.id + '/rappel-pieces', {});
    verifier('le client ne réclame pas les pièces', rappelClient.status === 403, 'statut ' + rappelClient.status);

    const rappelAutre = await t2.post('/api/dossiers/' + dossier.id + '/rappel-pieces', {});
    verifier('un autre transitaire ne réclame pas les pièces',
        rappelAutre.status === 403 || rappelAutre.status === 404, 'statut ' + rappelAutre.status);

    const rappel = await t1.post('/api/dossiers/' + dossier.id + '/rappel-pieces', {});
    verifier('le transitaire en charge réclame les pièces', rappel.status === 200, 'statut ' + rappel.status);
    verifier('les 3 pièces sont listées', ((rappel.body || {}).manquantes || []).length === 3,
        JSON.stringify((rappel.body || {}).manquantes));
    verifier('le client est notifié',
        !!un("SELECT id FROM notifications WHERE user_id = ? AND type = 'documents'", clientId));
    verifier('historique complété',
        String(un('SELECT historique FROM dossiers WHERE id = ?', dossier.id).historique).indexOf('Rappel des pièces') >= 0);

    /* Les trois pièces déposées : plus rien à réclamer. */
    const requises = piecesJson.pieces.standard.documentsRequis;
    requises.forEach((p, i) => {
        executer(
            "INSERT INTO documents (id, dossier_id, nom, type, taille, chemin) VALUES (?, ?, ?, ?, 0, '')",
            'doc_piece_' + i, dossier.id, p.nom, p.nom
        );
    });
    const rappelInutile = await t1.post('/api/dossiers/' + dossier.id + '/rappel-pieces', {});
    verifier('plus de rappel quand tout est présent', rappelInutile.status === 400,
        'statut ' + rappelInutile.status);

    console.log('\n=== BILAN ===\n  ' + reussis + ' reussis, ' + echecs + ' echec(s)');
    serveur.close();
    process.exit(echecs ? 1 : 0);
});
