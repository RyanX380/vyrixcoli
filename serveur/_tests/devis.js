/* ============================================================
   VyRixcoli - test des devis
   ------------------------------------------------------------
   Le transitaire en charge chiffre, le client du dossier accepte
   ou refuse, et le serveur recalcule toujours le total.

   Lancement :  node serveur/_tests/devis.js
   ============================================================ */

'use strict';

const path = require('node:path');
const os = require('node:os');

process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-devis-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';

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

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;

    console.log('\n=== 1. COMPTES ET DOSSIER ===\n');

    const cli = client(base);
    const c = await cli.post('/api/inscription', {
        role: 'client', nom: 'Client Devis', email: 'client-devis@test.local',
        motDePasse: 'motdepasse1'
    });
    verifier('client créé', c.status === 201, 'statut ' + c.status);

    const autre = client(base);
    await autre.post('/api/inscription', {
        role: 'client', nom: 'Autre Client', email: 'autre-devis@test.local',
        motDePasse: 'motdepasse1'
    });

    const tr = client(base);
    const t = await tr.post('/api/inscription', {
        role: 'transitaire', nom: 'Transitaire Devis', email: 'tr-devis@test.local',
        motDePasse: 'motdepasse1', societe: 'Devis Transit'
    });
    const trId = t.body.utilisateur.id;
    executer("UPDATE transitaires SET statut_verification = 'verifie' WHERE user_id = ?", trId);

    const creation = await cli.post('/api/dossiers', {
        colis: { type: 'standard', paysOrigine: 'CN', paysDestination: 'BJ' },
        coordonnees: { ville: 'Cotonou' },
        transitaireId: trId
    });
    const dossier = creation.body.dossier || {};
    verifier('dossier créé avec transitaire', creation.status === 201 && !!dossier.id, 'statut ' + creation.status);

    console.log('\n=== 2. ÉTABLIR UN DEVIS ===\n');

    const parClient = await cli.post('/api/dossiers/' + dossier.id + '/devis', {
        lignes: [{ libelle: 'Faux', montant: 1000 }]
    });
    verifier('le client ne crée pas de devis', parClient.status === 403, 'statut ' + parClient.status);

    const vide = await tr.post('/api/dossiers/' + dossier.id + '/devis', { lignes: [] });
    verifier('un devis vide est refusé', vide.status === 400, 'statut ' + vide.status);

    const negatif = await tr.post('/api/dossiers/' + dossier.id + '/devis', {
        lignes: [{ libelle: 'Transport', montant: -500 }]
    });
    verifier('un montant négatif est refusé', negatif.status === 400, 'statut ' + negatif.status);

    const sansLibelle = await tr.post('/api/dossiers/' + dossier.id + '/devis', {
        lignes: [{ libelle: '', montant: 1000 }]
    });
    verifier('une ligne sans libellé est refusée', sansLibelle.status === 400, 'statut ' + sansLibelle.status);

    const devis = await tr.post('/api/dossiers/' + dossier.id + '/devis', {
        /* Un total envoyé par le navigateur ne doit pas être pris en compte. */
        total: 1,
        lignes: [
            { libelle: 'Dédouanement', montant: 50000 },
            { libelle: 'Transport', montant: 25000 }
        ],
        valideJours: 7
    });
    verifier('le transitaire crée un devis', devis.status === 201, 'statut ' + devis.status);
    const dv = devis.body.devis || {};
    verifier('total recalculé par le serveur', dv.total === 75000, String(dv.total));
    verifier('statut « proposé »', dv.statut === 'envoye');
    verifier('date de validité posée', !!dv.valideJusquAu);
    verifier('le client est notifié',
        !!un("SELECT id FROM notifications WHERE user_id = ? AND type = 'devis'", c.body.utilisateur.id));

    console.log('\n=== 3. RÉPONSE DU CLIENT ===\n');

    const liste = await cli.get('/api/dossiers/' + dossier.id + '/devis');
    verifier('le client voit le devis', liste.status === 200 && (liste.body.devis || []).length === 1);

    const parAutre = await autre.post('/api/devis/' + dv.id + '/reponse', { accepter: true });
    verifier('un autre client ne répond pas', parAutre.status === 403, 'statut ' + parAutre.status);

    const parTransitaire = await tr.post('/api/devis/' + dv.id + '/reponse', { accepter: true });
    verifier('le transitaire ne répond pas à sa place', parTransitaire.status === 403, 'statut ' + parTransitaire.status);

    const accepte = await cli.post('/api/devis/' + dv.id + '/reponse', { accepter: true });
    verifier('le client accepte', accepte.status === 200 && accepte.body.statut === 'accepte',
        JSON.stringify(accepte.body));
    verifier('statut enregistré en base',
        un('SELECT statut FROM devis WHERE id = ?', dv.id).statut === 'accepte');
    verifier('le transitaire est notifié',
        !!un("SELECT id FROM notifications WHERE user_id = ? AND type = 'devis'", trId));
    verifier('historique complété',
        ((un('SELECT historique FROM dossiers WHERE id = ?', dossier.id).historique || '')).indexOf('Devis accepté') >= 0);

    const deuxFois = await cli.post('/api/devis/' + dv.id + '/reponse', { accepter: false });
    verifier('on ne répond pas deux fois', deuxFois.status === 400, 'statut ' + deuxFois.status);

    console.log('\n=== 4. REMPLACEMENT ET EXPIRATION ===\n');

    const premier = await tr.post('/api/dossiers/' + dossier.id + '/devis', {
        lignes: [{ libelle: 'Premier', montant: 1000 }]
    });
    const second = await tr.post('/api/dossiers/' + dossier.id + '/devis', {
        lignes: [{ libelle: 'Second', montant: 2000 }]
    });
    verifier('le nouveau devis remplace l\'ancien',
        un('SELECT statut FROM devis WHERE id = ?', premier.body.devis.id).statut === 'annule');
    verifier('le second est actif', second.body.devis.statut === 'envoye');

    executer("UPDATE devis SET valide_jusqu_au = '2020-01-01' WHERE id = ?", second.body.devis.id);
    const expire = await cli.post('/api/devis/' + second.body.devis.id + '/reponse', { accepter: true });
    verifier('un devis expiré est refusé', expire.status === 400, 'statut ' + expire.status);
    verifier('il passe au statut expiré',
        un('SELECT statut FROM devis WHERE id = ?', second.body.devis.id).statut === 'expire');

    console.log('\n=== BILAN ===\n  ' + reussis + ' reussis, ' + echecs + ' echec(s)');
    serveur.close();
    process.exit(echecs ? 1 : 0);
});
