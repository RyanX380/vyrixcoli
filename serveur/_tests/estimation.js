/* ============================================================
   VyRixcoli — test de l'estimation et du suivi
   ------------------------------------------------------------
   Vérifie la formule (mode déduit, fenêtre, dates), le
   réajustement honnête des délais, puis les deux routes :
   estimation publique et recherche dans les dossiers du compte.

   Lancement :  node serveur/_tests/estimation.js
   ============================================================ */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-estimation-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';

const estimation = require('../estimation');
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
        post: (c, b) => faire('POST', c, b),
        delete: (c) => faire('DELETE', c)
    };
}

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;
    const auj = estimation.isoDate(new Date());

    console.log('\n=== 1. DÉDUCTION DU MODE ===\n');

    verifier('même pays → routier', estimation.deduireMode('BJ', 'BJ') === 'routier');
    verifier('UEMOA → UEMOA → routier', estimation.deduireMode('SN', 'ML') === 'routier');
    verifier('Europe → aérien', estimation.deduireMode('FR', 'CI') === 'aerien');
    verifier('Chine → maritime', estimation.deduireMode('CN', 'BJ') === 'maritime');
    verifier('pays inconnu → maritime (repli)', estimation.deduireMode('XX', 'BJ') === 'maritime');

    console.log('\n=== 2. FENÊTRE D\'ESTIMATION ===\n');

    const e = estimation.estimer({ origine: 'CN', destination: 'BJ', dateCommande: '2026-12-01' });
    verifier('mode maritime déduit et signalé', e.mode === 'maritime' && e.modeDeduit === true);
    verifier('route maritime réelle > 15 000 km', e.distanceKm > 15000, e.distanceKm + ' km');
    verifier('fenêtre cohérente', e.joursMin >= 1 && e.joursMin < e.joursMax,
        e.joursMin + '..' + e.joursMax);
    verifier('dateDebut = commande + joursMin',
        e.dateDebut === estimation.ajouterJours('2026-12-01', e.joursMin));
    verifier('dateFin = commande + joursMax',
        e.dateFin === estimation.ajouterJours('2026-12-01', e.joursMax));

    const e2 = estimation.estimer({ origine: 'FR', destination: 'CI', mode: 'aerien', dateCommande: '2026-12-01' });
    verifier('mode imposé honoré', e2.mode === 'aerien' && e2.modeDeduit === false);
    verifier('aérien plus rapide que le maritime', e2.joursMax < e.joursMax,
        e2.joursMax + ' vs ' + e.joursMax);

    const eEnclave = estimation.estimer({ origine: 'SN', destination: 'BF', dateCommande: '2026-12-01' });
    const eCotier = estimation.estimer({ origine: 'SN', destination: 'TG', dateCommande: '2026-12-01' });
    verifier('destination enclavée allongée', eEnclave.joursMax > eCotier.joursMax,
        eEnclave.joursMax + ' vs ' + eCotier.joursMax);

    verifier('pays inconnu refusé', !!estimation.estimer({ origine: 'ZZ', destination: 'BJ' }).erreur);
    verifier('date absente → aujourd\'hui',
        estimation.estimer({ origine: 'FR', destination: 'CI' }).dateCommande === auj);

    console.log('\n=== 3. DATES ===\n');

    verifier('aujourd\'hui valide', estimation.dateValide(auj));
    verifier('format libre refusé', !estimation.dateValide('12/12/2026'));
    verifier('date future refusée', !estimation.dateValide(estimation.ajouterJours(auj, 5)));
    verifier('plus de 2 ans refusé', !estimation.dateValide('2023-01-01'));
    verifier('31 février refusé', !estimation.dateValide('2026-02-31'));
    verifier('moins de 2 ans accepté', estimation.dateValide('2025-06-01'));

    console.log('\n=== 4. RÉAJUSTEMENT APRÈS CHANGEMENT DE STATUT ===\n');

    const fin = estimation.ajouterJours(auj, 20);
    verifier('livré → fin = date du jour',
        estimation.reajusterFin(fin, 'livre', new Date()) === auj);
    verifier('sans fin → null', estimation.reajusterFin(null, 'livre', new Date()) === null);
    verifier('en transit → fin inchangée',
        estimation.reajusterFin(fin, 'envoye', new Date()) === fin);
    verifier('dédouanement resserre à +4 jours',
        estimation.reajusterFin(fin, 'dedouanement', new Date()) === estimation.ajouterJours(auj, 4));
    const dejaProche = estimation.ajouterJours(auj, 1);
    verifier('la fin n\'est jamais allongée',
        estimation.reajusterFin(dejaProche, 'dedouanement', new Date()) === dejaProche);

    verifier('pas encore de retard', estimation.retardJours(fin, 'envoye', new Date()) === 0);
    verifier('retard compté après la fin',
        estimation.retardJours(estimation.ajouterJours(auj, -2), 'envoye', new Date()) >= 2);
    verifier('livré → jamais de retard',
        estimation.retardJours(estimation.ajouterJours(auj, -2), 'livre', new Date()) === 0);

    console.log('\n=== 5. API PUBLIQUE D\'ESTIMATION ===\n');

    const r1 = await fetch(base + '/api/estimation?date=' + auj + '&origine=CN&destination=BJ');
    const j1 = await r1.json();
    verifier('estimation 200', r1.status === 200);
    verifier('mode renvoyé', !!(j1.estimation && j1.estimation.mode === 'maritime'));
    verifier('fenêtre renvoyée', !!(j1.estimation && j1.estimation.dateDebut && j1.estimation.dateFin));
    verifier('date de commande respectée', j1.estimation && j1.estimation.dateCommande === auj,
        j1.estimation && j1.estimation.dateCommande);

    const passe = estimation.ajouterJours(auj, -10);
    const r1b = await fetch(base + '/api/estimation?date=' + passe + '&origine=CN&destination=BJ');
    const j1b = await r1b.json();
    verifier('une date passée reste la référence',
        j1b.estimation && j1b.estimation.dateCommande === passe &&
        j1b.estimation.dateDebut === estimation.ajouterJours(passe, j1b.estimation.joursMin),
        j1b.estimation && j1b.estimation.dateCommande);

    const r2 = await fetch(base + '/api/estimation?date=' + auj + '&origine=ZZ&destination=BJ');
    verifier('pays inconnu → 400', r2.status === 400);
    const r3 = await fetch(base + '/api/estimation?date=abc&origine=CN&destination=BJ');
    verifier('date invalide → 400', r3.status === 400);
    const r4 = await fetch(base + '/api/estimation?date=' +
        estimation.ajouterJours(auj, 3) + '&origine=CN&destination=BJ');
    verifier('date future → 400', r4.status === 400);

    console.log('\n=== 6. RECHERCHE DANS LES DOSSIERS ===\n');

    const alice = client(base), bob = client(base);
    const ra = await alice.post('/api/inscription', {
        role: 'client', nom: 'Alice', email: 'alice@t.sn',
        motDePasse: 'motdepasse123', pays: 'SN'
    });
    const rb = await bob.post('/api/inscription', {
        role: 'client', nom: 'Bob', email: 'bob@t.sn',
        motDePasse: 'motdepasse123', pays: 'BJ'
    });
    verifier('Alice créée', ra.status === 201);
    verifier('Bob créé', rb.status === 201);

    const rAnon = await fetch(base + '/api/suivi/recherche?date=' + auj +
        '&origine=CN&destination=BJ');
    verifier('anonyme → 401', rAnon.status === 401);

    const dateCmd = estimation.ajouterJours(auj, -5);
    const dc = await alice.post('/api/dossiers', {
        colis: {
            type: 'standard', paysOrigine: 'CN', paysDestination: 'BJ',
            modeTransport: 'maritime', dateCommande: dateCmd
        },
        coordonnees: { ville: 'Cotonou' }
    });
    verifier('dossier créé', dc.status === 201);
    verifier('fenêtre posée à la création',
        !!(dc.body.dossier.datePrevueDebut && dc.body.dossier.datePrevueFin),
        JSON.stringify([dc.body.dossier.datePrevueDebut, dc.body.dossier.datePrevueFin]));
    verifier('fin après début',
        dc.body.dossier.datePrevueFin > dc.body.dossier.datePrevueDebut);

    const rs1 = await alice.get('/api/suivi/recherche?date=' + dateCmd +
        '&origine=CN&destination=BJ');
    verifier('recherche 200', rs1.status === 200);
    verifier('le dossier est trouvé', rs1.body.dossiers.length === 1,
        String(rs1.body.dossiers.length));
    verifier('numéro renvoyé (plus rien à saisir)',
        !!(rs1.body.dossiers[0] && rs1.body.dossiers[0].numero));
    verifier('estimation jointe au résultat',
        !!(rs1.body.dossiers[0] && rs1.body.dossiers[0].estimation &&
           rs1.body.dossiers[0].estimation.fin));

    const rs2 = await alice.get('/api/suivi/recherche?date=' +
        estimation.ajouterJours(dateCmd, -10) + '&origine=CN&destination=BJ');
    verifier('date hors tolérance → aucun résultat',
        !!(rs2.body.dossiers && rs2.body.dossiers.length === 0), rs2.status + '');
    const rs3 = await alice.get('/api/suivi/recherche?date=' + dateCmd +
        '&origine=CN&destination=TG');
    verifier('autre destination → aucun résultat', rs3.body.dossiers.length === 0);

    const rs4 = await bob.get('/api/suivi/recherche?date=' + dateCmd +
        '&origine=CN&destination=BJ');
    verifier('isolement : Bob ne voit pas le dossier d\'Alice',
        rs4.body.dossiers.length === 0);

    console.log('\n=== BILAN ===');
    console.log('  ' + reussis + ' reussis, ' + echecs + ' echec(s)');

    ['', '-wal', '-shm'].forEach(sfx => {
        try { fs.unlinkSync(process.env.VYR_BDD + sfx); } catch (e) {}
    });
    serveur.close(() => process.exit(echecs === 0 ? 0 : 1));
});
