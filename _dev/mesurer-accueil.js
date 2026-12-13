/* L'accueil sur 3G faible a regresse (2,7 s -> 5,4 s) alors que
   toutes les autres pages ont gagne. On mesure trois fois pour
   verifier que ce n'est pas du bruit, puis on detaille ce qui
   bloque. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

const PROFIL = { downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8, latency: 150 };

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });

    console.log('\n=== ACCUEIL : 3 MESURES SUR 3G FAIBLE ===\n');
    for (let i = 1; i <= 3; i++) {
        const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const page = await ctx.newPage();
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', Object.assign({ offline: false }, PROFIL));

        const reqs = [];
        const t0 = Date.now();
        page.on('response', async r => {
            try {
                let ko = 0;
                try { ko = (await r.body()).length; } catch (e) { ko = parseInt(r.headers()['content-length'] || '0', 10); }
                reqs.push({ ms: Date.now() - t0, ko: Math.round(ko / 1024), nom: r.url().replace(SITE, '') });
            } catch (e) {}
        });

        await page.goto(SITE + '/', { waitUntil: 'load', timeout: 90000 }).catch(() => {});
        await page.waitForTimeout(800);

        const fcp = await page.evaluate(() => {
            const p = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint');
            return p ? Math.round(p.startTime) : null;
        });
        console.log('  essai ' + i + ' : ecran visible a ' + fcp + ' ms, ' + reqs.length + ' requetes');
        if (i === 3) {
            console.log('\n  detail des requetes (ordre d arrivee) :\n');
            reqs.sort((a, b) => a.ms - b.ms).forEach(r =>
                console.log('    ' + String(r.ms).padStart(5) + ' ms  ' + String(r.ko).padStart(4) + ' Ko  ' + r.nom));
        }
        await ctx.close();
    }

    await nav.close();
})();
