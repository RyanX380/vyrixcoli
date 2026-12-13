/* Le serveur est-il lui-meme lent ? On mesure sans aucune limite
   de bande passante : c'est le temps de reponse pur, hors reseau. */

const http = require('http');

const PAGES = [
    ['/', 'accueil'],
    ['/pages/connexion.html', 'connexion'],
    ['/pages/suivi.html', 'suivi'],
    ['/css/style.css', 'style.css'],
    ['/js/api.js', 'api.js'],
    ['/pages/tableau-de-bord.html', 'tableau-de-bord']
];

function mesurer(chemin, cookie) {
    return new Promise(resolve => {
        const t = Date.now();
        const req = http.request({
            host: 'localhost', port: 3000, path: chemin, method: 'GET',
            headers: cookie ? { Cookie: cookie } : {}
        }, r => {
            let ko = 0;
            r.on('data', c => { ko += c.length; });
            r.on('end', () => resolve({
                chemin, ms: Date.now() - t, ko: Math.round(ko / 1024),
                encodage: r.headers['content-encoding'] || 'aucun',
                cache: r.headers['cache-control'] || 'aucun'
            }));
        });
        req.on('error', e => resolve({ chemin, ms: -1, ko: 0, erreur: e.message }));
        req.end();
    });
}

(async () => {
    console.log('\n=== TEMPS DE REPONSE DU SERVEUR (local, sans limitation) ===\n');

    /* Une session, pour mesurer aussi les pages qui injectent des donnees. */
    const login = await new Promise(resolve => {
        const corps = JSON.stringify({ email: 'demo-client@vyr.local', motDePasse: 'demo1234' });
        const req = http.request({
            host: 'localhost', port: 3000, path: '/api/connexion', method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corps) }
        }, r => {
            let cookie = '';
            const sc = r.headers['set-cookie'];
            if (sc) cookie = sc.map(c => c.split(';')[0]).join('; ');
            r.resume();
            r.on('end', () => resolve(cookie));
        });
        req.write(corps); req.end();
    });

    console.log('  sans session :');
    for (const [chemin, nom] of PAGES) {
        const m = await mesurer(chemin, null);
        console.log('    ' + nom.padEnd(16) + String(m.ms).padStart(5) + ' ms   ' +
            String(m.ko).padStart(4) + ' Ko   encodage : ' + m.encodage);
    }

    console.log('\n  avec session connectee (donnees injectees dans le HTML) :');
    for (const chemin of ['/', '/pages/mes-dossiers.html', '/pages/messagerie.html', '/pages/tableau-de-bord.html']) {
        const m = await mesurer(chemin, login);
        console.log('    ' + chemin.padEnd(30) + String(m.ms).padStart(5) + ' ms   ' +
            String(m.ko).padStart(4) + ' Ko   encodage : ' + m.encodage);
    }

    console.log('\n=== EN-TETE DE CACHE SUR LES RESSOURCES STATIQUES ===\n');
    for (const chemin of ['/css/style.css', '/js/api.js', '/images/hero.jpg']) {
        const m = await mesurer(chemin, null);
        console.log('    ' + chemin.padEnd(20) + ' cache : ' + m.cache);
    }
})();
