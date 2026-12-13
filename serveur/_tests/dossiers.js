/* ============================================================
   VyRixcoli — test des dossiers
   ------------------------------------------------------------
   Vérifie surtout l'ISOLLEMENT : un client ne doit pas pouvoir lire
   le dossier d'un autre, ni faire passer un transitaire pour un
   dossier qui n'est pas le sien. C'est le genre de faille qui ne se
   voit pas en Testant le parcours normal.

   Lancement :  node serveur/_tests/dossiers.js
   ============================================================ */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-dossiers-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';

const app = require('../server');
const { un } = require('../db');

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
        post: (c, b) => faire('POST', c, b),
        patch: (c, b) => faire('PATCH', c, b),
        delete: (c) => faire('DELETE', c),
        connecter: (email, mdp) => faire('POST', '/api/connexion', { email, motDePasse: mdp }),
        cookie: () => cookie
    };
}

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;

    console.log('\n=== 1. PRÉPARATION ===\n');

    const alice = client(base), bob = client(base), trans = client(base);

    const ra = await alice.post('/api/inscription', { role: 'client', nom: 'Alice', email: 'alice@t.sn', motDePasse: 'motdepasse123', pays: 'SN' });
    const rb = await bob.post('/api/inscription', { role: 'client', nom: 'Bob', email: 'bob@t.sn', motDePasse: 'motdepasse123', pays: 'BJ' });
    const rt = await trans.post('/api/inscription', { role: 'transitaire', nom: 'Tara', email: 'tara@t.sn', motDePasse: 'motdepasse123', societe: 'Tara SARL', paysCouverts: ['SN', 'BJ'] });

    verifier('Alice créée', ra.status === 201);
    verifier('Bob créé', rb.status === 201);
    verifier('Tara (transitaire) créée', rt.status === 201);

    /* On déclare Tara vérifiée : c'est le serveur qui décide de qui
       apparaît pour les clients, pas le front. */
    const { executer } = require('../db');
    executer("UPDATE transitaires SET statut_verification = 'verifie' WHERE user_id = ?", rt.body.utilisateur.id);

    console.log('\n=== 2. CRÉATION DE DOSSIER ===\n');

    const idA = ra.body.utilisateur.id;
    const idT = rt.body.utilisateur.id;

    const d1 = await alice.post('/api/dossiers', {
        colis: { type: 'standard', valeur: 150000, paysDestination: 'SN', modeTransport: 'routier' },
        coordonnees: { nom: 'Alice', ville: 'Dakar', telephone: '+221 77 00 00 00' },
        documents: [{ nom: 'facture.pdf', type: 'Facture', taille: 12000 }]
    });
    verifier('Alice crée un dossier', d1.status === 201, JSON.stringify(d1.body));
    const dossierA = d1.body.dossier && d1.body.dossier.id;
    verifier('le dossier porte un numéro', !!(d1.body.dossier && d1.body.dossier.numero));
    verifier('un brouillon démarre sans transitaire', d1.body.dossier.transitaireId === null);
    verifier('le statut initial est brouillon', d1.body.dossier.statut === 'brouillon');
    verifier('les documents sont conservés', d1.body.dossier.documents.length === 1, JSON.stringify(d1.body.dossier.documents));
    verifier('le colis est conservé tel quel', d1.body.dossier.colis.valeur === 150000);
    verifier('les coordonnées sont conservées', d1.body.dossier.coordonnees.ville === 'Dakar');

    const listeAlice = await alice.get('/api/dossiers');
    verifier('Alice voit son dossier', listeAlice.body.dossiers.length === 1);
    const listeBob = await bob.get('/api/dossiers');
    verifier('Bob ne voit pas le dossier d’Alice', listeBob.body.dossiers.length === 0,
        JSON.stringify(listeBob.body.dossiers));

    console.log('\n=== 3. ISOLLEMENT (le point critique) ===\n');

    const vol = await bob.get('/api/dossiers/' + dossierA);
    verifier('Bob ne peut pas lire le dossier d’Alice', vol.status === 404, 'statut ' + vol.status);

    const volModif = await bob.patch('/api/dossiers/' + dossierA, { statut: 'livre' });
    verifier('Bob ne peut pas modifier le dossier d’Alice', volModif.status === 404);

    const volSuppr = await bob.delete('/api/dossiers/' + dossierA);
    verifier('Bob ne peut pas supprimer le dossier d’Alice', volSuppr.status === 404);

    const volTrans = await trans.get('/api/dossiers/' + dossierA);
    verifier('un transitaire non désigné ne voit pas le dossier', volTrans.status === 404);

    const anonyme = await fetch(base + '/api/dossiers/' + dossierA);
    verifier('sans session, l’accès est refusé', anonyme.status === 401);

    console.log('\n=== 4. ENVOI DE LA DEMANDE ===\n');

    await trans.connecter('tara@t.sn', 'motdepasse123');
    const demande = await alice.post('/api/dossiers/' + dossierA + '/demandes', { transitaireId: idT });
    verifier('Alice envoie sa demande', demande.status === 201, JSON.stringify(demande.body));
    verifier('le dossier passe en « envoyé »', demande.body.dossier.statut === 'envoye');
    verifier('le transitaire est rattaché au dossier', demande.body.dossier.transitaireId === idT);
    const demandeId = demande.body.demande && demande.body.demande.id;

    const deuxieme = await alice.post('/api/dossiers/' + dossierA + '/demandes', { transitaireId: idT });
    verifier('on ne peut pas envoyer deux fois le même dossier', deuxieme.status === 400);

    const listeTrans = await trans.get('/api/dossiers');
    verifier('le transitaire voit maintenant le dossier', listeTrans.body.dossiers.length === 1);
    verifier('et il voit les coordonnées complètes',
        listeTrans.body.dossiers[0].coordonnees.ville === 'Dakar');

    console.log('\n=== 5. RÉPONSE DU TRANSITAIRE ===\n');

    const parBob = await (async () => {
        await bob.connecter('bob@t.sn', 'motdepasse123');
        return bob.post('/api/demandes/' + demandeId + '/reponse', { accepter: true });
    })();
    verifier('Bob ne peut pas répondre à la demande d’Alice', parBob.status === 404, 'statut ' + parBob.status);

    const accept = await trans.post('/api/demandes/' + demandeId + '/reponse', { accepter: true });
    verifier('le transitaire accepte', accept.status === 200, JSON.stringify(accept.body));
    verifier('le dossier passe en « accepté »', accept.body.dossier.statut === 'accepte');

    const reponse2 = await trans.post('/api/demandes/' + demandeId + '/reponse', { accepter: true });
    verifier('on ne peut pas répondre deux fois', reponse2.status === 400);

    console.log('\n=== 6. REFUS AVEC MOTIF ===\n');

    const d2 = await alice.post('/api/dossiers', { colis: { type: 'standard' }, coordonnees: {} });
    const d2id = d2.body.dossier.id;
    const dm2 = await alice.post('/api/dossiers/' + d2id + '/demandes', { transitaireId: idT });
    const refusSansMotif = await trans.post('/api/demandes/' + dm2.body.demande.id + '/reponse', { accepter: false });
    verifier('un refus sans motif est refusé', refusSansMotif.status === 400);

    const refus = await trans.post('/api/demandes/' + dm2.body.demande.id + '/reponse',
        { accepter: false, motif: 'Documents incomplets' });
    verifier('un refus avec motif passe', refus.status === 200);
    verifier('le dossier est marqué refusé', refus.body.dossier.statut === 'refuse');
    verifier('le motif est conservé', refus.body.demande.motifRefus === 'Documents incomplets');

    console.log('\n=== 7. ANNULATION PAR LE CLIENT ===\n');

    const d3 = await alice.post('/api/dossiers', { colis: {}, coordonnees: {} });
    const d3id = d3.body.dossier.id;
    const dm3 = await alice.post('/api/dossiers/' + d3id + '/demandes', { transitaireId: idT });
    const parTrans = await trans.post('/api/demandes/' + dm3.body.demande.id + '/annuler', {});
    verifier('le transitaire ne peut pas annuler la demande du client', parTrans.status === 404);

    const annulation = await alice.post('/api/demandes/' + dm3.body.demande.id + '/annuler', {});
    verifier('le client annule sa demande', annulation.status === 200);
    verifier('le dossier revient en brouillon', annulation.body.dossier.statut === 'brouillon');
    verifier('le transitaire est détaché', annulation.body.dossier.transitaireId === null);

    console.log('\n=== 8. MODIFICATIONS ===\n');

    const maj = await alice.patch('/api/dossiers/' + dossierA, {
        historique: [{ date: new Date().toISOString(), auteur: 'client', texte: 'Document ajouté' }]
    });
    verifier('le client peut ajouter une ligne d’historique', maj.status === 200);
    verifier('l’historique est enregistré', maj.body.dossier.historique.length === 1);

    const mauvaisStatut = await alice.patch('/api/dossiers/' + dossierA, { statut: 'statut-inexistant' });
    verifier('un statut inconnu est refusé', mauvaisStatut.status === 400);

    const transitaireSurColis = await trans.patch('/api/dossiers/' + dossierA, { colis: { valeur: 0 } });
    verifier('le transitaire peut modifier le dossier qu’il traite',
        transitaireSurColis.status === 200, 'statut ' + transitaireSurColis.status);

    console.log('\n=== 9. SUPPRESSION ===\n');

    const supprEnvoye = await alice.delete('/api/dossiers/' + dossierA);
    verifier('un dossier envoyé ne peut pas être supprimé', supprEnvoye.status === 400);

    const suppr = await alice.delete('/api/dossiers/' + d3id);
    verifier('un brouillon peut être supprimé par son client', suppr.status === 200, 'statut ' + suppr.status);

    const apres = await alice.get('/api/dossiers');
    verifier('le dossier supprimé a disparu', !apres.body.dossiers.some(x => x.id === d3id));

    console.log('\n=== 10. PERSISTANCE ===\n');
    verifier('les données sont bien en base (le serveur survit au redémarrage)',
        !!un('SELECT id FROM dossiers WHERE id = ?', dossierA));

    console.log('\n=== BILAN ===');
    console.log('  ' + reussis + ' reussis, ' + echecs + ' echec(s)');

    ['', '-wal', '-shm'].forEach(sfx => {
        try { fs.unlinkSync(process.env.VYR_BDD + sfx); } catch (e) {}
    });
    serveur.close(() => process.exit(echecs === 0 ? 0 : 1));
});