/* Capture la barre de navigation a plusieurs positions de defilement,
   pour voir si du contenu colore passe derriere le verre. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();

    await page.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'alice.finale@vif.sn', motDePasse: 'motdepasse123' }) });
    });

    for (const url of ['/pages/mes-dossiers.html', '/pages/tableau-de-bord.html']) {
        await page.goto(SITE + url, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(800);

        const nom = url.replace(/[^a-z]/gi, '');
        for (const y of [0, 100, 200, 300, 400, 500]) {
            await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y);
            await page.waitForTimeout(400);
            const reel = await page.evaluate(() => Math.round(window.scrollY));
            await page.screenshot({
                path: 'E:/VyRixcoli/_dev/captures/navbar-' + nom + '-' + reel + '.png',
                clip: { x: 480, y: 0, width: 960, height: 68 }
            });
        }
        console.log('  captures faites pour ' + url);
    }

    console.log('\n  dossier : _dev/captures/');
    await nav.close();
})();
