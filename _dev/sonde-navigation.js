/* La barre de navigation du PC montre une tache orange derriere les
   liens. Deux pistes : le fond du menu est-il translucide, et laisse
   passer le contenu qui defile dessous ? Ou un element est-il
   vraiment peint la ?

   On interroge les elements du coin superieur droit, et on compare
   avec et sans defilement. */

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
            body: JSON.stringify({ email: 'demo-client@vyr.local', motDePasse: 'demo1234' }) });
    });

    for (const [nom, url] of [['accueil', '/'], ['mes-dossiers', '/pages/mes-dossiers.html']]) {
        await page.goto(SITE + url, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(900);

        const r = await page.evaluate(() => {
            const barre = document.querySelector('.main-nav');
            const cs = getComputedStyle(barre);
            const bb = barre.getBoundingClientRect();

            /* Ce qui se trouve sous la partie droite de la barre. */
            const zoneX = bb.right - 340;
            const enDessous = [];
            for (const e of document.querySelectorAll('body *')) {
                const c = getComputedStyle(e);
                if (c.position === 'fixed' || c.position === 'sticky') continue;
                if (c.visibility === 'hidden' || c.opacity === '0') continue;
                const b = e.getBoundingClientRect();
                if (b.width === 0 || b.height === 0) continue;
                if (b.top < bb.bottom && b.bottom > bb.top && b.right > zoneX) {
                    const fond = c.backgroundColor;
                    const degrade = c.backgroundImage !== 'none';
                    if ((fond && fond !== 'rgba(0, 0, 0, 0)') || degrade) {
                        enDessous.push({
                            el: e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ').filter(Boolean).slice(0, 2).join('.'),
                            fond: fond,
                            degrade: degrade ? c.backgroundImage.slice(0, 60) : '',
                            y: Math.round(b.top) + '-' + Math.round(b.bottom)
                        });
                    }
                }
            }
            return {
                barre: {
                    position: cs.position,
                    fond: cs.backgroundColor,
                    backdrop: cs.backdropFilter,
                    opacite: cs.opacity,
                    hauteur: Math.round(bb.height),
                    zIndex: cs.zIndex
                },
                enDessous: enDessous.slice(0, 6)
            };
        });

        console.log('\n=== ' + nom + ' ===\n');
        console.log('  barre de navigation :');
        console.log('    position   : ' + r.barre.position);
        console.log('    fond       : ' + r.barre.fond);
        console.log('    backdrop   : ' + r.barre.backdrop);
        console.log('    hauteur    : ' + r.barre.hauteur + ' px   z-index ' + r.barre.zIndex);
        console.log('  elements peints juste dessous, a droite :');
        if (!r.enDessous.length) console.log('    aucun');
        r.enDessous.forEach(e => {
            console.log('    ' + e.el.padEnd(30) + ' y=' + e.y.padEnd(9) + ' fond=' + e.fond);
            if (e.degrade) console.log('        degrade : ' + e.degrade);
        });

        await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/nav-' + nom + '.png', clip: { x: 900, y: 0, width: 540, height: 90 } });
    }

    console.log('\n  images : nav-accueil.png, nav-mes-dossiers.png');
    await nav.close();
})();
