/* Temps de chargement reel, sur connexion lente.

   Profil : Fast 3G (1,6 Mbit/s, 150 ms de latence). C'est ce que
   rencontres un utilisateur au Senegal ou au Benin sur un forfait
   mobile ordinaire — pas le pire cas, le cas courant.

   On mesure aussi le cas où Google Fonts est injoignable : la feuille
   de style distante bloque le rendu, et si elle ne repond pas, la
   page attend. Or Google est loin d'Afrique de l'Ouest. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

const PAGES = [
    ['accueil', '/'],
    ['connexion', '/pages/connexion.html'],
    ['simulateur', '/pages/simulateur.html'],
    ['suivi (globe + d3)', '/pages/suivi.html'],
    ['messagerie', '/pages/messagerie.html']
];

const PROFILS = {
    'Fast 3G (1,6 Mbit/s, 150 ms)': { download: 1.6 * 1024 * 1024 / 8, upload: 750 * 1024 / 8, latency: 150 },
    '4G (9 Mbit/s, 60 ms)': { download: 9 * 1024 * 1024 / 8, upload: 1.5 * 1024 * 1024 / 8, latency: 60 }
};

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu'] });

    for (const [nomProfil, profil] of Object.entries(PROFILS)) {
        console.log('\n=========================================================');
        console.log('  ' + nomProfil);
        console.log('=========================================================\n');

        for (const [nom, url] of PAGES) {
            const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
            const page = await ctx.newPage();

            const cdp = await ctx.newCDPSession(page);
            await cdp.send('Network.enable');
            await cdp.send('Network.emulateNetworkConditions', {
                offline: false, latency: profil.latency,
                downloadThroughput: profil.download, uploadThroughput: profil.upload
            });

            let octets = 0, requetes = 0, compresse = null;
            page.on('response', async r => {
                requetes++;
                try {
                    const h = r.headers();
                    const taille = parseInt(h['content-length'] || '0', 10);
                    if (taille) octets += taille;
                    if (compresse === null) compresse = h['content-encoding'] || 'aucune';
                } catch (e) {}
            });

            const debut = Date.now();
            await page.goto(SITE + url, { waitUntil: 'load', timeout: 90000 }).catch(e => {});
            const chargement = Date.now() - debut;

            const m = await page.evaluate(() => {
                const nav2 = performance.getEntriesByType('navigation')[0];
                const paints = performance.getEntriesByType('paint');
                const fcp = paints.find(p => p.name === 'first-contentful-paint');
                return {
                    domContentLoaded: nav2 ? Math.round(nav2.domContentLoadedEventEnd) : null,
                    charge: nav2 ? Math.round(nav2.loadEventEnd) : null,
                    premierPeinture: fcp ? Math.round(fcp.startTime) : null
                };
            });

            console.log('  ' + nom.padEnd(22) +
                ' ecran visible a ' + String(m.premierPeinture === null ? '-' : m.premierPeinture + ' ms').padStart(7) +
                ' | page prete a ' + String(m.charge === null ? '-' : m.charge + ' ms').padStart(8) +
                ' | ' + String(requetes).padStart(2) + ' requetes, ' +
                Math.round(octets / 1024) + ' Ko' + (compresse ? ' (' + compresse + ')' : ''));

            await ctx.close();
        }
    }

    /* --- Le cas des polices injoignables --- */
    console.log('\n=========================================================');
    console.log('  Google Fonts INJOIGNABLE (blocage du rendu ?)');
    console.log('=========================================================\n');

    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.route('**://fonts.googleapis.com/**', r => r.abort());
    await page.route('**://fonts.gstatic.com/**', r => r.abort());
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
        offline: false, latency: 150,
        downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8
    });

    const debut = Date.now();
    await page.goto(SITE + '/', { waitUntil: 'load', timeout: 60000 }).catch(e => {});
    const total = Date.now() - debut;
    const m = await page.evaluate(() => {
        const fcp = performance.getEntriesByType('paint').find(p => p.name === 'first-contentful-paint');
        return {
            fcp: fcp ? Math.round(fcp.startTime) : null,
            titre: document.querySelector('h1') ? document.querySelector('h1').textContent.trim().slice(0, 30) : null,
            visible: document.querySelector('h1') ? document.querySelector('h1').getBoundingClientRect().height > 0 : false
        };
    });
    console.log('  page prete en ' + total + ' ms');
    console.log('  premier ecran visible a ' + (m.fcp === null ? '— (jamais)' : m.fcp + ' ms'));
    console.log('  titre visible : ' + (m.visible ? 'oui — « ' + m.titre + ' »' : 'NON'));

    await ctx.close();
    await nav.close();
})();