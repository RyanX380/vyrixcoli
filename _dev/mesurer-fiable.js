/* Mesure fiable : plusieurs essais, mediane.

   Une seule mesure sur cet accueil donnait 816 ms puis 2 180 ms :
   trop dispersé pour conclure. On repete, et on isole le poids des
   polices en les bloquant une fois. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

const PROFILS = {
    '3G faible (1,6 Mbit/s)': { downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8, latency: 150 },
    '4G (9 Mbit/s)': { downloadThroughput: 9 * 1024 * 1024 / 8, uploadThroughput: 1.5 * 1024 * 1024 / 8, latency: 60 }
};

const PAGES = [['accueil', '/'], ['connexion', '/pages/connexion.html'], ['simulateur', '/pages/simulateur.html'], ['suivi', '/pages/suivi.html']];
const ESSAIS = 5;

function mediane(liste) {
    const t = liste.slice().sort((a, b) => a - b);
    return t[Math.floor(t.length / 2)];
}

async function mesurer(nav, profil, url, sansPolices) {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    if (sansPolices) await page.route('**/vendor/polices/*.woff2', r => r.abort());
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', Object.assign({ offline: false }, profil));
    await page.goto(SITE + url, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(500);
    const fcp = await page.evaluate(() => {
        const p = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint');
        return p ? Math.round(p.startTime) : null;
    });
    await ctx.close();
    return fcp === null ? 9999 : fcp;
}

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });

    console.log('\n=== TEMPS AVANT PREMIER ECRAN VISIBLE (mediane de ' + ESSAIS + ') ===\n');

    for (const [nomProfil, profil] of Object.entries(PROFILS)) {
        console.log('  --- ' + nomProfil + ' ---');
        for (const [nom, url] of PAGES) {
            const valeurs = [];
            for (let i = 0; i < ESSAIS; i++) valeurs.push(await mesurer(nav, profil, url, false));
            console.log('    ' + nom.padEnd(12) + String(mediane(valeurs)).padStart(6) + ' ms   (essais : ' + valeurs.join(', ') + ')');
        }
        console.log('');
    }

    console.log('  --- 3G faible, SANS les polices ---');
    for (const [nom, url] of PAGES.slice(0, 2)) {
        const valeurs = [];
        for (let i = 0; i < ESSAIS; i++) valeurs.push(await mesurer(nav, PROFILS['3G faible (1,6 Mbit/s)'], url, true));
        console.log('    ' + nom.padEnd(12) + String(mediane(valeurs)).padStart(6) + ' ms   (essais : ' + valeurs.join(', ') + ')');
    }

    await nav.close();
})();
