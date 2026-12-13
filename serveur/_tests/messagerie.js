/* ============================================================
   VyRixcoli — test de la messagerie
   ------------------------------------------------------------
   node serveur/_tests/messagerie.js
   ============================================================ */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const TMP = path.join(os.tmpdir(), 'vyrixcoli-msg-' + Date.now());
fs.mkdirSync(TMP, { recursive: true });

process.env.VYR_BDD = path.join(TMP, 'bdd.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';

const app = require('../server');
const { un, tout } = require('../db');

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
        const type = r.headers.get('content-type') || '';
        return { status: r.status, body: type.includes('json') ? await r.json() : null };
    };
    return {
        get: (c) => faire('GET', c),
        post: (c, b) => faire('POST', c, b),
        inscrire: (d) => faire('POST', '/api/inscription', d)
    };
}

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;

    console.log('\n=== 1. PRÉPARATION ===\n');

    const alice = client(base), bob = client(base), tara = client(base);
    const ra = await alice.inscrire({ role: 'client', nom: 'Alice', email: 'alice@t.sn', motDePasse: 'motdepasse123', pays: 'SN' });
    const rb = await bob.inscrire({ role: 'client', nom: 'Bob', email: 'bob@t.sn', motDePasse: 'motdepasse123', pays: 'BJ' });
    const rt = await tara.inscrire({ role: 'transitaire', nom: 'Tara', email: 'tara@t.sn', motDePasse: 'motdepasse123', societe: 'Tara SARL', paysCouverts: ['SN'] });
    verifier('Alice, Bob et Tara créés', ra.status === 201 && rb.status === 201 && rt.status === 201);

    require('../db').executer(
        "UPDATE transitaires SET statut_verification = 'verifie' WHERE user_id = ?", rt.body.utilisateur.id);

    const d = await alice.post('/api/dossiers', {
        colis: { type: 'standard', valeur: 100000, paysDestination: 'SN' },
        coordonnees: { nom: 'Alice', ville: 'Dakar' }
    });
    const dossierId = d.body.dossier.id;
    verifier('dossier créé', d.status === 201);

    console.log('\n=== 2. PAS DE TRANSITAIRE, PAS DE CONVERSATION ===\n');

    const tropTôt = await alice.post('/api/dossiers/' + dossierId + '/messages', { texte: 'Bonjour ?' });
    verifier('on ne parle pas sur un dossier sans transitaire', tropTôt.status === 400,
        'statut ' + tropTôt.status);
    verifier('et le message dit pourquoi',
        /transitaire/i.test(tropTôt.body.erreur), tropTôt.body.erreur);

    console.log('\n=== 3. PREMIER MESSAGE ===\n');

    await alice.post('/api/dossiers/' + dossierId + '/demandes', { transitaireId: rt.body.utilisateur.id });

    const vide = await alice.post('/api/dossiers/' + dossierId + '/messages', { texte: '   ' });
    verifier('un message vide est refusé', vide.status === 400);

    const tropLong = await alice.post('/api/dossiers/' + dossierId + '/messages', { texte: 'a'.repeat(4001) });
    verifier('un message trop long est refusé', tropLong.status === 400);

    const m1 = await alice.post('/api/dossiers/' + dossierId + '/messages', { texte: 'Bonjour, mon colis arrive quand ?' });
    verifier('Alice peut écrire', m1.status === 201, JSON.stringify(m1.body));
    verifier('le message a bien son auteur', m1.body.message.deId === ra.body.utilisateur.id);
    verifier('il part en non-lu', m1.body.message.lu === false);

    const fil = await alice.get('/api/dossiers/' + dossierId + '/messages');
    verifier('le fil contient le message', fil.body.messages.length === 1);

    console.log('\n=== 4. RÉPONSE DU TRANSITAIRE ===\n');

    const m2 = await tara.post('/api/dossiers/' + dossierId + '/messages', { texte: 'Bonjour, sous 48h.' });
    verifier('Tara peut répondre', m2.status === 201);

    const filTara = await tara.get('/api/dossiers/' + dossierId + '/messages');
    verifier('Tara voit les deux messages', filTara.body.messages.length === 2);
    verifier('dans l\'ordre chronologique',
        filTara.body.messages[0].texte.indexOf('Bonjour, mon colis') === 0);

    console.log('\n=== 5. ISOLATION (le point critique) ===\n');

    const volLecture = await bob.get('/api/dossiers/' + dossierId + '/messages');
    verifier('Bob ne peut pas lire la conversation', volLecture.status === 404, 'statut ' + volLecture.status);

    const volEcrit = await bob.post('/api/dossiers/' + dossierId + '/messages', { texte: 'Je me faufile' });
    verifier('Bob ne peut pas écrire dans la conversation', volEcrit.status === 404);

    const volLu = await bob.post('/api/dossiers/' + dossierId + '/messages/lues', {});
    verifier('Bob ne peut pas marquer la conversation comme lue', volLu.status === 404);

    const listeBob = await bob.get('/api/messagerie');
    verifier('la messagerie de Bob ne contient rien', listeBob.body.conversations.length === 0,
        JSON.stringify(listeBob.body.conversations));

    const anonyme = await fetch(base + '/api/messagerie');
    verifier('sans session, la messagerie est inaccessible', anonyme.status === 401);

    console.log('\n=== 6. NON-LUS ===\n');

    const convTara = await tara.get('/api/messagerie');
    verifier('Tara voit la conversation', convTara.body.conversations.length === 1);
    verifier('avec un message non lu', convTara.body.conversations[0].nonLus === 1,
        JSON.stringify(convTara.body.conversations[0]));
    verifier('le dernier message est le sien',
        convTara.body.conversations[0].dernierMessage.texte.indexOf('48h') > 0);

    const convAlice = await alice.get('/api/messagerie');
    verifier('Alice a un message non lu de Tara', convAlice.body.conversations[0].nonLus === 1);

    await alice.post('/api/dossiers/' + dossierId + '/messages/lues', {});
    const convAlice2 = await alice.get('/api/messagerie');
    verifier('après marquage, plus rien de non lu', convAlice2.body.conversations[0].nonLus === 0);

    const marquees = await alice.get('/api/dossiers/' + dossierId + '/messages');
    const deTara = marquees.body.messages.filter(m => m.deId !== ra.body.utilisateur.id);
    verifier('les messages reçus sont marqués lus', deTara.every(m => m.lu === true));

    console.log('\n=== 7. LES DEUX VOIENT LE MÊME FIL ===\n');

    const filAlice = await alice.get('/api/dossiers/' + dossierId + '/messages');
    verifier('Alice voit toujours 2 messages', filAlice.body.messages.length === 2);
    const idsA = filAlice.body.messages.map(m => m.id).join(',');
    const idsT = filTara.body.messages.map(m => m.id).join(',');
    verifier('et exactement les mêmes', idsA === idsT);

    console.log('\n=== 8. NOTIFICATION ===\n');

    const notifsTara = await tara.get('/api/notifications');
    const types = notifsTara.body.notifications.map(n => n.type);
    verifier('Tara est prévenu du message', types.indexOf('message') >= 0, JSON.stringify(types));

    console.log('\n=== 9. PERSISTANCE ===\n');

    verifier('les messages sont en base',
        tout("SELECT * FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE dossier_id = ?)", dossierId).length === 2);
    verifier('une seule conversation a été créée',
        tout('SELECT * FROM conversations WHERE dossier_id = ?', dossierId).length === 1);

    console.log('\n=== 10. ACCEPTATION : LA CONVERSATION DOIT S\'OUVRIR ===\n');
    /* Ce point a ete casse : a l'acceptation, le serveur rangeait
       l'identifiant de la demande dans demande_active_id, alors que
       le front y lit « aucune demande en cours ». La conversation restait
       donc verrouillee. Et aucun message d'accueil n'etait envoye,
       alors que la version locale en envoyait un. */

    const d2 = await alice.post('/api/dossiers', {
        colis: { type: 'standard' },
        coordonnees: { nom: 'Alice', ville: 'Dakar' }
    });
    const dossier2 = d2.body.dossier.id;
    await alice.post('/api/dossiers/' + dossier2 + '/demandes', { transitaireId: rt.body.utilisateur.id });

    const demandes = await tara.get('/api/dossiers/' + dossier2 + '/demandes');
    const dm2 = demandes.body.demandes.find(x => x.statut === 'en_attente');

    const rep = await tara.post('/api/demandes/' + dm2.id + '/reponse', { accepter: true });
    verifier('Tara accepte la demande', rep.status === 200, JSON.stringify(rep.body).slice(0, 90));

    verifier('le dossier passe en « accepte »', rep.body.dossier.statut === 'accepte', rep.body.dossier.statut);
    verifier('et la demande active est vidée',
        rep.body.dossier.demandeActiveId === null, JSON.stringify(rep.body.dossier.demandeActiveId));
    verifier('c\'est la convention qu\'attend le front',
        rep.body.dossier.demandeActiveId === null);

    verifier('un message d\'accueil est parti',
        !!rep.body.messageAccueilId, JSON.stringify(rep.body.messageAccueilId));

    const accueil = un('SELECT * FROM messages WHERE id = ?', rep.body.messageAccueilId);
    verifier('écrit par le transitaire', accueil && accueil.expediteur_id === rt.body.utilisateur.id);
    verifier('cite le numéro du dossier', accueil && accueil.texte.indexOf(d2.body.dossier.numero) >= 0,
        accueil ? accueil.texte : 'absent');
    verifier('le client le voit dans le fil',
        (await alice.get('/api/dossiers/' + dossier2 + '/messages')).body.messages.length === 1);
    verifier('et il arrive en non lu pour lui',
        (await alice.get('/api/messagerie')).body.conversations
            .filter(c => c.dossierId === dossier2)[0].nonLus === 1);

    /* Sans message, aucune conversation ne doit s'ouvrir. */
    const d3 = await alice.post('/api/dossiers', { colis: { type: 'standard' }, coordonnees: {} });
    const dossier3 = d3.body.dossier.id;
    await alice.post('/api/dossiers/' + dossier3 + '/demandes', { transitaireId: rt.body.utilisateur.id });
    const sansMessage = (await alice.get('/api/messagerie')).body.conversations
        .filter(c => c.dernierMessage === null);
    verifier('un dossier sans échange n\'a pas de dernier message',
        sansMessage.every(c => c.total === 0));

    console.log('\n=== 11. ORDRE : DEUX MESSAGES DANS LA MÊME SECONDE ===\n');
    /* datetime('now') n'a qu'une precision a la seconde : sans
       departage, deux messages partis coup sur coup sortaient dans un
       ordre arbitraire. Le message d'accueil pouvait apparaitre apres
       la reponse du client. */

    const d4 = await alice.post('/api/dossiers', { colis: { type: 'standard' }, coordonnees: {} });
    const dossier4 = d4.body.dossier.id;
    await alice.post('/api/dossiers/' + dossier4 + '/demandes', { transitaireId: rt.body.utilisateur.id });
    const dm4 = (await tara.get('/api/dossiers/' + dossier4 + '/demandes')).body.demandes[0];
    await tara.post('/api/demandes/' + dm4.id + '/reponse', { accepter: true });
    await alice.post('/api/dossiers/' + dossier4 + '/messages', { texte: 'PREMIER' });
    await alice.post('/api/dossiers/' + dossier4 + '/messages', { texte: 'SECOND' });
    await alice.post('/api/dossiers/' + dossier4 + '/messages', { texte: 'TROISIEME' });

    const ordre = (await alice.get('/api/dossiers/' + dossier4 + '/messages')).body.messages;
    const texte = ordre.map(m => m.texte);
    const RANG = { PREMIER: 0, SECOND: 1, TROISIEME: 2 };
    verifier('les messages arrivent dans l\'ordre d\'écriture',
        texte.join('|') === texte.slice().sort(function (x, y) { return RANG[x] - RANG[y]; }).join('|'),
        texte.join(' | '));
    verifier('le message d\'accueil reste en tête',
        /accepte/.test(texte[0]), texte[0]);
    verifier('et les trois messages suivent, dans l\'ordre',
        texte.slice(1).join('|') === 'PREMIER|SECOND|TROISIEME', texte.slice(1).join(' | '));
    verifier('chaque message porte son rang d\'insertion',
        ordre.every((m, k) => typeof m.seq === 'number') && ordre[ordre.length - 1].seq > ordre[0].seq);

    console.log('\n=== BILAN ===');
    console.log('  ' + reussis + ' reussis, ' + echecs + ' echec(s)');

    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    serveur.close(() => process.exit(echecs === 0 ? 0 : 1));
});