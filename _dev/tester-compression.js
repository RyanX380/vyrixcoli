/* Verifie que la compression est bien en place, et mesure le gain.
   On compare la meme ressource avec et sans Accept-Encoding: gzip,
   et on controle que le revalidation ETag (304) reste intact. */

const http = require('node:http');
const zlib = require('node:zlib');

const RESSOURCES = [
    '/', '/pages/connexion.html', '/pages/suivi.html',
    '/css/style.css', '/js/api.js', '/js/globe.js',
    '/vendor/land-110m.json', '/images/hero.jpg'
];

function requete(chemin, avecGzip, enteteSupplementaire) {
    return new Promise(resolve => {
        const entetes = Object.assign({ Connection: 'close' }, enteteSupplementaire || {});
        if (avecGzip) entetes['Accept-Encoding'] = 'gzip';
        const t = Date.now();
        const req = http.request({ host: 'localhost', port: 3000, path: chemin, method: 'GET', headers: entetes }, r => {
            const morceaux = [];
            r.on('data', c => morceaux.push(c));
            r.on('end', () => {
                const brut = Buffer.concat(morceaux);
                resolve({
                    chemin, code: r.statusCode,
                    octets: brut.length,
                    encodage: r.headers['content-encoding'] || 'aucun',
                    type: r.headers['content-type'] || '',
                    etag: r.headers['etag'] || 'aucun',
                    ms: Date.now() - t,
                    tailleReelle: r.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(brut).length : brut.length
                });
            });
        });
        req.on('error', e => resolve({ chemin, erreur: e.message }));
        req.end();
    });
}

(async () => {
    console.log('\n=== GAIN DE LA COMPRESSION ===\n');
    console.log('  ressource                  sans gzip   avec gzip    gain   encodage');
    console.log('  ' + '-'.repeat(70));

    let totalSans = 0, totalAvec = 0;

    for (const chemin of RESSOURCES) {
        const s = await requete(chemin, false);
        const c = await requete(chemin, true);
        if (s.erreur || c.erreur) { console.log('  ' + chemin + ' : ' + (s.erreur || c.erreur)); continue; }

        totalSans += s.octets;
        totalAvec += c.octets;

        const gain = s.octets > 0 ? Math.round((1 - c.octets / s.octets) * 100) : 0;
        const art = c.octets < s.octets ? String(gain) + ' %' : '—';

        console.log('  ' + chemin.padEnd(24) +
            String(s.octets).padStart(8) + ' o' +
            String(c.octets).padStart(10) + ' o' +
            art.padStart(8) + '   ' + c.encodage +
            (c.type.indexOf('image') >= 0 ? '  (image : non compressee,.volume_x)' : ''));
    }

    console.log('  ' + '-'.repeat(70));
    console.log('  ' + 'TOTAL'.padEnd(24) + String(totalSans).padStart(8) + ' o' +
        String(totalAvec).padStart(10) + ' o' +
        (String(Math.round((1 - totalAvec / totalSans) * 100)) + ' %').padStart(8));
    console.log('\n  ' + Math.round(totalSans / 1024) + ' Ko -> ' + Math.round(totalAvec / 1024) + ' Ko');

    /* --- Le 304 doit toujours fonctionner --- */
    console.log('\n=== REVALIDATION (visite suivante) ===\n');
    for (const chemin of ['/css/style.css', '/js/api.js', '/']) {
        const p = await requete(chemin, true);
        const s = await requete(chemin, true, p.etag ? { 'If-None-Match': p.etag } : {});
        console.log('  ' + chemin.padEnd(20) + ' 1re : ' + p.code + ' (' + p.octets + ' o)' +
            '   2e avec ETag : ' + s.code + ' (' + s.octets + ' o)' +
            (s.code === 304 ? '  -> le navigateur ne retelecharge rien' : '  <<< A VERIFIER'));
    }

    /* --- L'API doit rester du JSON valide --- */
    console.log('\n=== API (JSON, doit rester valide) ===\n');
    const api = await new Promise(resolve => {
        const corps = JSON.stringify({ email: 'alice.finale@vif.sn', motDePasse: 'motdepasse123' });
        const req = http.request({
            host: 'localhost', port: 3000, path: '/api/connexion', method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corps), 'Accept-Encoding': 'gzip' }
        }, r => {
            const m = [];
            r.on('data', c => m.push(c));
            r.on('end', () => {
                const brut = Buffer.concat(m);
                let ok = false;
                try {
                    const texte = r.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(brut).toString('utf8') : brut.toString('utf8');
                    const obj = JSON.parse(texte);
                    ok = !!obj.utilisateur;
                } catch (e) { }
                resolve({ code: r.statusCode, encodage: r.headers['content-encoding'] || 'aucun', octets: brut.length, jsonValide: ok });
            });
        });
        req.write(corps); req.end();
    });
    console.log('  reponse ' + api.code + ', encodage ' + api.encodage + ', ' + api.octets + ' o' +
        ', JSON valide apres decompression : ' + (api.jsonValide ? 'oui' : 'NON <<<'));
})();
