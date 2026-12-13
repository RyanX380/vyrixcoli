/* Verifie que la feuille de style du site est bien appliquee apres
   l'ajout de la compression : un CSS casse se verrait sur la typo,
   les couleurs et la mise en page. */

const { chromium } = require('playwright-core');

(async () => {
    const nav = await chromium.launch({
        executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        args: ['--headless=new', '--disable-gpu', '--hide-scrollbars']
    });
    const ctx = await nav.newContext({
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true
    });
    const page = await ctx.newPage();
    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    const r = await page.evaluate(() => {
        const h1 = document.querySelector('h1');
        const cs = getComputedStyle(h1);
        const nav = document.querySelector('nav, .main-nav');
        const carte = document.querySelector('.card, .stat-card, .step, .feature-card');
        return {
            h1: h1.textContent.trim().slice(0, 34),
            police: cs.fontFamily.split(',')[0].replace(/"/g, ''),
            tailleH1: cs.fontSize,
            grasH1: cs.fontWeight,
            couleurH1: cs.color,
            fondNav: nav ? getComputedStyle(nav).backgroundColor : 'nav introuvable',
            carteStylee: carte ? getComputedStyle(carte).borderRadius : 'aucune carte'
        };
    });

    console.log('\n=== RENDU APRES COMPRESSION ===\n');
    console.log('  titre      : « ' + r.h1 + ' »');
    console.log('  police     : ' + r.police + '  ' + r.tailleH1 + '  graisse ' + r.grasH1);
    console.log('  couleur    : ' + r.couleurH1);
    console.log('  fond nav   : ' + r.fondNav);
    console.log('  arrondi    : ' + r.carteStylee);

    await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/verif-compression.png', fullPage: false });
    console.log('\n  capture : _dev/captures/verif-compression.png');

    await nav.close();
})();
