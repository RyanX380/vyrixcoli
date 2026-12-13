/* Mesure le fond REEL de la barre de navigation, texte masque.

   Les captures precedentes laissaient passer le bouton orange et les
   lettres : on mesurait le mauvais endroit. Ici on masque les liens
   le temps de la capture — ce qui reste est exactement le fond vu a
   travers le verre, sans qu'on y ajoute le texte adeviner. */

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

    await page.goto(SITE + '/pages/mes-dossiers.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);

    for (const y of [0, 200]) {
        await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y);
        await page.waitForTimeout(400);

        /* Le texte disparait, le fond reste. */
        await page.addStyleTag({ content: '.main-nav .nav-link, .main-nav .btn-user, .main-nav .nav-nouveau, .main-nav .burger { visibility: hidden !important; }' });
        await page.waitForTimeout(250);

        const boite = await page.evaluate(() => {
            const b = document.querySelector('.main-nav').getBoundingClientRect();
            return { x: Math.round(b.left), y: Math.round(b.top), width: Math.round(b.width), height: Math.round(b.height) };
        });

        await page.screenshot({
            path: 'E:/VyRixcoli/_dev/captures/fond-menu-' + y + '.png',
            clip: boite
        });
        console.log('  capture du fond seul, defilement ' + y + '  (' + boite.width + 'x' + boite.height + ')');
    }

    await nav.close();
})();
