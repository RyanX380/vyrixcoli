/* Scan : vérifie qu'un fichier hostile ne peut pas être stocké avec
   une extension exécutée (.html/.svg) ni servi sans protection. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const B = 'http://127.0.0.1:3000';
const H = { 'content-type': 'application/json' };

async function main() {
    const ins = await fetch(B + '/api/inscription', {
        method: 'POST', headers: H,
        body: JSON.stringify({ nom: 'Scan XSS', email: 'xss' + Date.now() + '@t.local', motDePasse: 'MotDePasse123', role: 'client' })
    });
    console.log('inscription:', ins.status);
    const cookie = (ins.headers.get('set-cookie') || '').split(';')[0];

    const d = await fetch(B + '/api/dossiers', {
        method: 'POST', headers: { ...H, cookie },
        body: JSON.stringify({ colis: { type: 'carton' }, coordonnees: { ville: 'Cotonou' } })
    });
    const dj = await d.json();
    const id = dj.dossier && dj.dossier.id;
    const uj = await ins.json();
    const uid = uj.utilisateur && uj.utilisateur.id;
    console.log('dossier:', d.status, id, '| compte:', uid);
    if (!id || !uid) { console.log('REPONSE:', JSON.stringify(dj)); return; }

    const essais = [
        { nom: 'payload.html', type: 'text/plain', contenu: '<script>alert(1)</script>' },
        { nom: 'img.svg', type: 'image/png', contenu: '<svg onload=alert(1)>' },
        { nom: 'facture.pdf', type: 'application/pdf', contenu: '%PDF-1.4 test' }
    ];
    for (const e of essais) {
        const fd = new FormData();
        fd.append('fichier', new Blob([e.contenu], { type: e.type }), e.nom);
        const r = await fetch(B + '/api/dossiers/' + id + '/documents', { method: 'POST', headers: { cookie }, body: fd });
        const txt = await r.text();
        console.log('upload ' + e.nom + ' (d\u00e9clar\u00e9 ' + e.type + ') -> ' + r.status + ' ' + txt.slice(0, 160));
    }

    const dossier = path.join(__dirname, '..', 'donnees', 'fichiers', 'u' + uid);
    if (fs.existsSync(dossier)) {
        for (const f of fs.readdirSync(dossier)) console.log('  stock\u00e9 :', f);
    }

    /* Sert le fichier stock\u00e9 via /fichiers et affiche les en-t\u00eates. */
    if (fs.existsSync(dossier)) {
        const f = fs.readdirSync(dossier).find(x => x.endsWith('.txt')) || fs.readdirSync(dossier)[0];
        if (f) {
            const anon = await fetch(B + '/fichiers/u' + uid + '/' + f);
            console.log('GET anonyme ->', anon.status, '(401 attendu)');
            const r = await fetch(B + '/fichiers/u' + uid + '/' + f, { headers: { cookie } });
            console.log('GET avec session ->', r.status,
                '| Content-Type:', r.headers.get('content-type'),
                '| CSP:', r.headers.get('content-security-policy'),
                '| nosniff:', r.headers.get('x-content-type-options'));
        }
    }
}
main().catch(e => { console.error('ERREUR', e); process.exit(1); });
