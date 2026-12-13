const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);

    /* Le pied de page, encadre. */
    const pied = await page.$('footer');
    if (pied) await pied.screenshot({ path: 'E:/VyRixcoli/_dev/captures/logo-pied.png' });

    /* Et l'en-tete, pour comparer les deux. */
    const nav2 = await page.$('.main-nav');
    if (nav2) await nav2.screenshot({ path: 'E:/VyRixcoli/_dev/captures/logo-entete.png' });

    const etat = await page.evaluate(() => {
        const l = document.querySelector('.main-nav .logo');
        const f = document.querySelector('.footer-logo');
        const lire = (el) => {
            if (!el) return null;
            const img = el.querySelector('img');
            const t = el.querySelector('.logo-texte');
            const a = el.querySelector('.logo-accent');
            const r = el.getBoundingClientRect();
            return {
                hauteur: Math.round(r.height),
                largeur: Math.round(r.width),
                imgChargee: img ? img.naturalWidth > 0 : false,
                imgSrc: img ? img.getAttribute('src') : null,
                texte: t ? t.textContent : null,
                couleurTexte: t ? getComputedStyle(t).color : null,
                couleurAccent: a ? getComputedStyle(a).color : null
            };
        };
        return { entete: lire(l), pied: lire(f) };
    });

    console.log('\n=== EN-TETE ===');
    console.log(JSON.stringify(etat.entete, null, 1));
    console.log('\n=== PIED DE PAGE ===');
    console.log(JSON.stringify(etat.pied, null, 1));
    console.log('\n  captures : logo-entete.png, logo-pied.png');

    await nav.close();
})();
