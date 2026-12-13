/* Scan : vérifie les correctifs du 2e lot sur un serveur lancé.
   - /fichiers : 401 anonyme, 200 propriétaire, 403 autre compte
   - statut : 403 pour un client, 403 pour un transitaire hors dossier
   - historique : auteur réel forcé (pas de « douanier »)
   - transitaire non vérifié : 400 à la désignation
   - paiement : montant serveur (rappel) */
'use strict';
const B = 'http://127.0.0.1:3000';
const H = { 'content-type': 'application/json' };

async function compte(role) {
    const r = await fetch(B + '/api/inscription', {
        method: 'POST', headers: H,
        body: JSON.stringify({
            nom: role === 'client' ? 'Alice Scan' : 'Tara Scan',
            email: role + '-scan-' + Date.now() + '-' + Math.floor(Math.random() * 1e6) + '@t.local',
            motDePasse: 'MotDePasse123', role,
            societe: 'Scan SARL'
        })
    });
    const j = await r.json();
    return { cookie: (r.headers.get('set-cookie') || '').split(';')[0], id: j.utilisateur.id, status: r.status };
}

async function api(cookie, url, opt = {}) {
    const r = await fetch(B + url, Object.assign({ headers: Object.assign({ cookie }, opt.body !== undefined ? H : {}) }, opt));
    let body = null;
    try { body = await r.json(); } catch (e) { body = null; }
    return { status: r.status, body };
}

async function main() {
    const alice = await compte('client');
    const bob = await compte('client');
    const tara = await compte('transitaire');
    console.log('comptes:', alice.status, bob.status, tara.status);

    /* 1. Vérification du transitaire : désignation sans vérification */
    const d = await api(alice.cookie, '/api/dossiers', {
        method: 'POST', body: JSON.stringify({ colis: { type: 'carton' }, coordonnees: { ville: 'Cotonou' } })
    });
    const id = d.body.dossier.id;
    const dmSansVerif = await api(alice.cookie, '/api/dossiers/' + id + '/demandes', {
        method: 'POST', body: JSON.stringify({ transitaireId: tara.id })
    });
    console.log('désignation transitaire NON vérifié ->', dmSansVerif.status, '(400 attendu)', JSON.stringify(dmSansVerif.body));

    /* 2. Histoire forgée : auteur « douanier » depuis un compte client */
    const h = await api(alice.cookie, '/api/dossiers/' + id, {
        method: 'PATCH',
        body: JSON.stringify({ historique: [{ date: new Date().toISOString(), auteur: 'douanier', texte: 'Dossier vérifié par la douane' }] })
    });
    const ligne = h.body && h.body.dossier && h.body.dossier.historique && h.body.dossier.historique.slice(-1)[0];
    console.log('PATCH historique (auteur « douanier ») ->', h.status, '| auteur stocké:', ligne && ligne.auteur, '(client attendu)');

    /* 3. Statut forgé par un client */
    const s = await api(alice.cookie, '/api/dossiers/' + id, {
        method: 'PATCH', body: JSON.stringify({ statut: 'livre' })
    });
    console.log('client impose statut « livre » ->', s.status, '(403 attendu)', JSON.stringify(s.body));

    /* 4. Autre compte : /fichiers d'Alice vu par Bob */
    const fd = new FormData();
    fd.append('fichier', new Blob(['test pdf'], { type: 'application/pdf' }), 'facture.pdf');
    const up = await fetch(B + '/api/dossiers/' + id + '/documents', { method: 'POST', headers: { cookie: alice.cookie }, body: fd });
    const upj = await up.json();
    const fichier = (upj.document && upj.document.chemin || '').split('/').slice(-2).join('/');
    console.log('upload:', up.status, fichier);
    if (fichier) {
        const anon = await fetch(B + '/fichiers/' + fichier);
        const bobV = await fetch(B + '/fichiers/' + fichier, { headers: { cookie: bob.cookie } });
        const aliceV = await fetch(B + '/fichiers/' + fichier, { headers: { cookie: alice.cookie } });
        console.log('/fichiers anonyme ->', anon.status, '(401 attendu) | Bob ->', bobV.status, '(403 attendu) | Alice ->', aliceV.status, '(200 attendu)',
            '| CSP:', aliceV.headers.get('content-security-policy'));
    }

    /* 5. Vérifié ensuite : la désignation passe */
    const { executer } = require('../db');
    executer("UPDATE transitaires SET statut_verification = 'verifie' WHERE user_id = ?", tara.id);
    const dmOk = await api(alice.cookie, '/api/dossiers/' + id + '/demandes', {
        method: 'POST', body: JSON.stringify({ transitaireId: tara.id })
    });
    console.log('désignation transitaire VÉRIFIÉ ->', dmOk.status, '(201 attendu)');

    /* 6. Le transitaire en charge peut changer le statut */
    const s2 = await api(tara.cookie, '/api/dossiers/' + id, {
        method: 'PATCH', body: JSON.stringify({ statut: 'recu' })
    });
    console.log('transitaire en charge passe « recu » ->', s2.status, '(200 attendu)');
}
main().catch(e => { console.error('ERREUR', e); process.exit(1); });
