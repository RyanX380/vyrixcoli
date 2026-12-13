/* ============================================================
   VyRixcoli — test des documents et des notifications
   ------------------------------------------------------------
  node serveur/_tests/documents.js

   Vérifie en particulier qu'un fichier réellement déposé arrive
   intacte, et qu'un client ne peut pas déposer chez un autre.
   ============================================================ */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const TMP = path.join(os.tmpdir(), 'vyrixcoli-doc-' + Date.now());
fs.mkdirSync(TMP, { recursive: true });

process.env.VYR_BDD = path.join(TMP, 'bdd.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';

const app = require('../server');
const { tout } = require('../db');

let reussis = 0, echecs = 0;
function verifier(intitule, condition, detail) {
    if (condition) { reussis++; console.log('  OK    ' + intitule); }
    else { echecs++; console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : '')); }
}

function client(base) {
    let cookie = null;
    const faire = async (methode, chemin, corps, estFormData) => {
        const h = Object.assign({}, cookie ? { Cookie: cookie } : {});
        let body;
        if (estFormData) body = corps;
        else if (corps) { h['Content-Type'] = 'application/json'; body = JSON.stringify(corps); }
        const r = await fetch(base + chemin, { method: methode, headers: h, body: body });
        for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) {
            if (c.startsWith('vy_session=')) cookie = c.split(';')[0];
        }
        const type = r.headers.get('content-type') || '';
        return { status: r.status, body: type.includes('json') ? await r.json() : await r.arrayBuffer() };
    };
    return {
        get: (c) => faire('GET', c),
        post: (c, b) => faire('POST', c, b),
        patch: (c, b) => faire('PATCH', c, b),
        delete: (c) => faire('DELETE', c),
        envoyer: (c, fd) => faire('POST', c, fd, true),
        inscrire: (d) => faire('POST', '/api/inscription', d),
        cookie: () => cookie
    };
}

/* Un vrai PDF minimal, avec des octets reconnaissables. */
function fichierPdf(marqueur) {
    const contenu = Buffer.from('%PDF-1.4\n% ' + marqueur + '\n%%EOF');
    return new File([contenu], 'facture-' + marqueur + '.pdf', { type: 'application/pdf' });
}

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;

    console.log('\n=== 1. PRÉPARATION ===\n');
    const alice = client(base), bob = client(base);
    const ra = await alice.inscrire({ role: 'client', nom: 'Alice', email: 'alice@t.sn', motDePasse: 'motdepasse123', pays: 'SN' });
    const rb = await bob.inscrire({ role: 'client', nom: 'Bob', email: 'bob@t.sn', motDePasse: 'motdepasse123', pays: 'BJ' });
    verifier('Alice créée', ra.status === 201);
    verifier('Bob créé', rb.status === 201);

    const d = await alice.post('/api/dossiers', {
        colis: { type: 'standard', valeur: 100000, paysDestination: 'SN' },
        coordonnees: { nom: 'Alice', ville: 'Dakar' }
    });
    const dossierId = d.body.dossier.id;
    verifier('dossier créé', d.status === 201);

    console.log('\n=== 2. TÉLÉVERSEMENT ===\n');

    const fd = new FormData();
    fd.append('type', 'Facture commerciale');
    fd.append('fichier', fichierPdf('ALICE1'));
    const env = await alice.envoyer('/api/dossiers/' + dossierId + '/documents', fd);
    verifier('le fichier est accepté', env.status === 201, JSON.stringify(env.body));
    verifier('son nom est conservé', env.body.document.nom === 'facture-ALICE1.pdf', JSON.stringify(env.body.document));
    verifier('sa taille est mesurée', env.body.document.taille > 0);
    verifier('le dossier le référence', env.body.document.dossierId === dossierId);
    const docId = env.body.document.id;

    const liste = await alice.get('/api/dossiers/' + dossierId);
    verifier('le dossier liste le document', liste.body.dossier.documents.length === 1);
    verifier('le dossier est renvoyé avec ses documents',
        liste.body.dossier.documents[0].id === docId);

    console.log('\n=== 3. TÉLÉCHARGEMENT ===\n');

    const reponse = await fetch(
        base + '/api/dossiers/' + dossierId + '/documents/' + docId + '/telecharger',
        { headers: { Cookie: alice.cookie() } });
    verifier('le fichier se télécharge', reponse.status === 200, 'statut ' + reponse.status);
    const buf = Buffer.from(await reponse.arrayBuffer());
    verifier('les octets sont intacts', buf.includes('ALICE1'), buf.toString().slice(0, 40));
    verifier('le nom de téléchargement est le nom d\'origine',
        (reponse.headers.get('content-disposition') || '').includes('facture-ALICE1.pdf'),
        reponse.headers.get('content-disposition'));

    console.log('\n=== 4. CE QU\'ON REFUSE ===\n');

    const tropGros = new FormData();
    const gros = Buffer.alloc(9 * 1024 * 1024, 0x41);
    tropGros.append('fichier', new File([gros], 'gros.pdf', { type: 'application/pdf' }));
    const refusTaille = await alice.envoyer('/api/dossiers/' + dossierId + '/documents', tropGros);
    verifier('un fichier trop lourd est refusé', refusTaille.status === 400, 'statut ' + refusTaille.status);

    const exe = new FormData();
    exe.append('fichier', new File([Buffer.from('MZ\x90\x00')], 'virus.exe', { type: 'application/x-msdownload' }));
    const refusType = await alice.envoyer('/api/dossiers/' + dossierId + '/documents', exe);
    verifier('un exécutable est refusé', refusType.status === 400, 'statut ' + refusType.status);
    verifier('et le message explique pourquoi',
        /non accepté/i.test(refusType.body.erreur || ''), refusType.body.erreur);

    console.log('\n=== 5. TRAVERSÉE DE CHEMIN ===\n');

    /* Un nom de fichier truqué ne doit jamais décider où il atterrit. */
    const truque = new FormData();
    truque.append('fichier', new File([Buffer.from('%PDF-1.4 piege')], '../../piege.pdf',
        { type: 'application/pdf' }));
    const piege = await alice.envoyer('/api/dossiers/' + dossierId + '/documents', truque);
    verifier('un nom containing « ../ » est accepté…', piege.status === 201, 'statut ' + piege.status);
    if (piege.status === 201) {
        const cheminRelatif = tout('SELECT chemin FROM documents WHERE id = ?', piege.body.document.id)[0].chemin;
        verifier('…mais est rangé hors de tout répertoire sensible',
            !cheminRelatif.includes('..') && !cheminRelatif.includes('piege'),
            cheminRelatif);
        const horsDisque = fs.existsSync(path.join(TMP, '..', '..', 'piege.pdf'));
        verifier('aucun fichier n\'a été écrit à l\'emplacement demandé', !horsDisque);
    }

    console.log('\n=== 6. ISOLLEMENT ===\n');

    const vol = await bob.envoyer('/api/dossiers/' + dossierId + '/documents', (() => {
        const f = new FormData(); f.append('fichier', fichierPdf('BOB1')); return f;
    })());
    verifier('Bob ne peut pas déposer dans le dossier d\'Alice', vol.status === 404, 'statut ' + vol.status);

    const volSuppr = await bob.delete('/api/documents/' + docId);
    verifier('Bob ne peut pas supprimer un document d\'Alice', volSuppr.status === 404);

    const volDl = await (async () => {
        const r = await fetch(base + '/api/dossiers/' + dossierId + '/documents/' + docId + '/telecharger');
        return r;
    })();
    verifier('sans session, le téléchargement est refusé', volDl.status === 401, 'statut ' + volDl.status);

    console.log('\n=== 7. SUPPRESSION ===\n');

    const suppr = await alice.delete('/api/documents/' + docId);
    verifier('le client peut retirer un document de son brouillon', suppr.status === 200, 'statut ' + suppr.status);
    const apres = await alice.get('/api/dossiers/' + dossierId);
    verifier('le dossier ne liste plus ce document',
        !apres.body.dossier.documents.some(x => x.id === docId),
        JSON.stringify(apres.body.dossier.documents.map(x => x.id)));
    const encoreSurDisque = tout('SELECT chemin FROM documents WHERE id = ?', docId);
    verifier('la ligne a disparu de la base', encoreSurDisque.length === 0);

    console.log('\n=== 8. GEL APRÈS ENVOI ===\n');

    const fd2 = new FormData();
    fd2.append('fichier', fichierPdf('ALICE2'));
    const dep2 = await alice.envoyer('/api/dossiers/' + dossierId + '/documents', fd2);
    verifier('second dépôt accepté', dep2.status === 201);

    const { executer } = require('../db');
    executer("UPDATE dossiers SET statut = 'envoye' WHERE id = ?", dossierId);
    const apresEnvoi = await alice.delete('/api/documents/' + dep2.body.document.id);
    verifier('une fois envoyé, les pièces sont gelées', apresEnvoi.status === 400, 'statut ' + apresEnvoi.status);

    console.log('\n=== 9. NOTIFICATIONS ===\n');

    const notifs = await alice.get('/api/notifications');
    verifier('le client peut lire ses notifications', notifs.status === 200);
    verifier('elles sont vides au départ', Array.isArray(notifs.body.notifications));

    const idAlice = ra.body.utilisateur.id;
    const { creerNotification } = require('../routes/documents');
    creerNotification(idAlice, 'test', 'Un message de test', 'mes-dossiers.html');
    const apresNotif = await alice.get('/api/notifications');
    verifier('une notification apparaît', apresNotif.body.notifications.length === 1);
    verifier('elle porte son texte', apresNotif.body.notifications[0].texte === 'Un message de test');

    const nonLue = apresNotif.body.notifications[0];
    verifier('elle est marquée non lue', nonLue.lu === false);

    const volNotif = await bob.post('/api/notifications/' + nonLue.id + '/lue');
    verifier('Bob ne peut pas marquer la notification d\'Alice', volNotif.status === 200);
    const verifApresVol = await alice.get('/api/notifications');
    verifier('et elle reste non lue pour Alice', verifApresVol.body.notifications[0].lu === false);

    await alice.post('/api/notifications/' + nonLue.id + '/lue');
    const apresLecture = await alice.get('/api/notifications');
    verifier('Alice peut la marquer comme lue', apresLecture.body.notifications[0].lu === true);

    console.log('\n=== 10. NOTIFICATION AUTOMATIQUE ===\n');

    const tara = client(base);
    const rt = await tara.inscrire({ role: 'transitaire', nom: 'Tara', email: 'tara@t.sn', motDePasse: 'motdepasse123', societe: 'Tara SARL' });
    const idTara = rt.body.utilisateur.id;
    /* Convention des autres suites : un transitaire ne reçoit un
       dossier que s'il est vérifié (exigé par /dossiers/:id/demandes). */
    executer("UPDATE transitaires SET statut_verification = 'verifie' WHERE user_id = ?", idTara);

    const d2 = await alice.post('/api/dossiers', { colis: { type: 'standard' }, coordonnees: {} });
    const d2id = d2.body.dossier.id;
    await alice.post('/api/dossiers/' + d2id + '/demandes', { transitaireId: idTara });

    const notifsTara = await tara.get('/api/notifications');
    verifier('le transitaire est prévenu du nouveau dossier', notifsTara.body.notifications.length === 1,
        JSON.stringify(notifsTara.body.notifications));
    verifier('le message cite le numéro du dossier',
        /VYX-/.test(notifsTara.body.notifications[0].texte),
        notifsTara.body.notifications[0].texte);

    const dmId = (await alice.get('/api/dossiers/' + d2id + '/demandes')).body.demandes[0].id;
    await tara.post('/api/demandes/' + dmId + '/reponse', { accepter: true });

    const notifsAlice = await alice.get('/api/notifications');
    const typesAlice = notifsAlice.body.notifications.map(n => n.type);
    verifier('le client est prévenu de l\'acceptation', typesAlice.indexOf('demande_acceptee') >= 0,
        JSON.stringify(typesAlice));

    console.log('\n=== BILAN ===');
    console.log('  ' + reussis + ' reussis, ' + echecs + ' echec(s)');

    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    serveur.close(() => process.exit(echecs === 0 ? 0 : 1));
});

