/* Verifie l'hebergement des polices.

   Trois questions :
   1. Aucune requete ne part-elle encore vers Google ?
   2. Les polices se chargent-elles vraiment, ou le navigateur
      retombe-t-il sur une police de remplacement ?
   3. Le CSP bloque-t-il quelque chose, maintenant qu'il n'autorise
      plus que le site lui-meme ? */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    const externes = [];
    const problemes = [];
    const policesChargees = [];

    page.on('request', r => {
        const u = r.url();
        if (u.startsWith(SITE)) return;
        if (u.startsWith('data:') || u.startsWith('about:')) return;
        externes.push(u);
    });
    page.on('response', r => {
        if (/\.woff2?$/.test(new URL(r.url()).pathname)) policesChargees.push(r.status() + ' ' + r.url().split('/').pop());
    });
    page.on('console', m => { if (m.type() === 'error') problemes.push(m.text().slice(0, 160)); });
    page.on('pageerror', e => problemes.push('JS: ' + e.message.slice(0, 160)));

    await page.goto(SITE + '/', { waitUntil: 'networkidle' });
    /* On attend que les polices soient pretes avant de juger. */
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);

    const r = await page.evaluate(() => {
        const h1 = document.querySelector('h1');
        const p = document.querySelector('p');
        const mesure = (el) => {
            if (!el) return null;
            return getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, '');
        };
        return {
            h1Police: mesure(h1),
            pPolice: mesure(p),
            soraChargee: document.fonts.check('600 35px Sora'),
            interChargee: document.fonts.check('400 16px Inter'),
            policesDeclarees: [...document.fonts].map(f => f.family + ' ' + f.weight + ' ' + f.status),
            nbPolices: document.fonts.size
        };
    });

    console.log('\n=== 1. APPELS VERS L EXTERIEUR ===\n');
    if (externes.length === 0) console.log('  aucun — le site ne contacte plus personne');
    else externes.forEach(u => console.log('  ' + u));

    console.log('\n=== 2. POLICES ===\n');
    console.log('  declarees       : ' + r.nbPolices);
    r.policesDeclarees.forEach(f => console.log('    ' + f));
    console.log('  titre h1        : ' + r.h1Police);
    console.log('  paragraphe      : ' + r.pPolice);
    console.log('  Sora chargee    : ' + (r.soraChargee ? 'oui' : 'NON'));
    console.log('  Inter chargee   : ' + (r.interChargee ? 'oui' : 'NON'));
    console.log('  fichiers woff2  : ' + (policesChargees.length ? policesChargees.join(', ') : 'aucun'));

    console.log('\n=== 3. ERREURS (CSP comprises) ===\n');
    if (problemes.length === 0) console.log('  aucune');
    else problemes.forEach(p => console.log('  ' + p));

    await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/polices-locales.png', fullPage: false });

    const ok = externes.length === 0 && r.soraChargee && r.interChargee && problemes.length === 0;
    console.log('\n  resultat : ' + (ok ? 'OK' : 'A CORRIGER'));

    await nav.close();
    process.exit(ok ? 0 : 1);
})();
