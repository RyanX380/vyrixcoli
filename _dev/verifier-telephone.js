/* Verifie le numero de telephone : affichage, lien, et lisibilite
   reelle sur telephone. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

const ATTENDU_AFFICHE = '+229 01 29 49 83 29';
const ATTENDU_LIEN = 'tel:+2290129498329';

const PAGES = [
    ['accueil', '/'],
    ['contact', '/pages/contact.html'],
    ['mentions-legales', '/pages/mentions-legales.html']
];

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    let pb = 0;

    for (const [nom, url] of PAGES) {
        await page.goto(SITE + url, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(900);

        const r = await page.evaluate(() => {
            const tel = document.querySelector('a[href^="tel:"]');
            const direct = document.querySelector('.contact-direct-numero');
            const lire = (el) => {
                if (!el) return null;
                const rect = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return {
                    texte: el.textContent.trim(),
                    lien: el.getAttribute('href'),
                    largeur: Math.round(rect.width),
                    hauteur: Math.round(rect.height),
                    couleur: cs.color,
                    visible: rect.width > 0 && rect.height > 0
                };
            };
            return { pied: lire(tel), contact: lire(direct) };
        });

        const cible = r.contact || r.pied;
        const bons =
            cible.texte === ATTENDU_AFFICHE &&
            cible.lien === ATTENDU_LIEN &&
            cible.visible &&
            cible.hauteur >= 32;

        if (!bons) pb++;
        console.log('\n  ' + nom);
        if (r.pied) console.log('    pied de page : « ' + r.pied.texte + ' » -> ' + r.pied.lien +
            '   ' + r.pied.largeur + 'x' + r.pied.hauteur + ' px');
        if (r.contact) console.log('    page contact : « ' + r.contact.texte + ' » -> ' + r.contact.lien +
            '   ' + r.contact.largeur + 'x' + r.contact.hauteur + ' px');
        console.log('    couleur ' + cible.couleur + '   ' + (bons ? 'OK' : '<<< A CORRIGER'));
    }

    /* Captures. */
    await page.goto(SITE + '/pages/contact.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);
    const bloc = await page.$('.contact-direct');
    if (bloc) await bloc.screenshot({ path: 'E:/VyRixcoli/_dev/captures/tel-contact.png' });

    await page.goto(SITE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    const pied = await page.$('.footer-about');
    if (pied) await pied.screenshot({ path: 'E:/VyRixcoli/_dev/captures/tel-pied.png' });

    console.log('\n  ' + (pb === 0 ? 'tout est correct' : pb + ' page(s) en defaut'));
    await nav.close();
    process.exit(pb === 0 ? 0 : 1);
})();
