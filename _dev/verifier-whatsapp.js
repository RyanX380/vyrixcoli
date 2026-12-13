/* Verifie le telephone et WhatsApp : liens, icones, lisibilite. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

const ATTENDU_TEL = 'tel:+2290129498329';
const ATTENDU_WA = 'https://wa.me/2290129498329';

const PAGES = [['accueil', '/'], ['contact', '/pages/contact.html'], ['guide', '/pages/guide.html']];

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    let pb = 0;

    for (const [nom, url] of PAGES) {
        await page.goto(SITE + url, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(800);

        const r = await page.evaluate(() => {
            const lire = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const rect = el.getBoundingClientRect();
                const svg = el.querySelector('svg');
                return {
                    href: el.getAttribute('href'),
                    cible: el.getAttribute('target') || '',
                    rel: el.getAttribute('rel') || '',
                    etiquette: el.getAttribute('aria-label') || '',
                    texte: el.textContent.trim(),
                    taille: Math.round(rect.width) + 'x' + Math.round(rect.height),
                    icone: !!svg,
                    couleur: getComputedStyle(el).color
                };
            };
            return {
                tel: lire('.footer-tel'),
                wa: lire('.footer-whatsapp'),
                telContact: lire('.contact-direct-numero'),
                waContact: lire('.contact-direct-whatsapp')
            };
        });

        console.log('\n  ' + nom);
        for (const [etiquette, lien, attendu] of [
            ['tel  pied   ', r.tel, ATTENDU_TEL],
            ['wa   pied   ', r.wa, ATTENDU_WA],
            ['tel  contact', r.telContact, ATTENDU_TEL],
            ['wa   contact', r.waContact, ATTENDU_WA]
        ]) {
            if (!lien) continue;
            const bon = lien.href === attendu && lien.icone;
            if (!bon) pb++;
            console.log('    ' + etiquette + ' : ' + lien.taille.padEnd(9) +
                (lien.icone ? ' icone oui ' : ' ICONE NON') +
                ' ' + lien.couleur.padEnd(20) +
                (bon ? 'OK' : '<<< ' + lien.href));
        }
        /* Le lien WhatsApp doit s'ouvrir a part, sans donner la main a la page ouverte. */
        if (r.wa && !(r.wa.cible === '_blank' && /noopener/.test(r.wa.rel) && /noreferrer/.test(r.wa.rel))) {
            pb++;
            console.log('    wa   pied    : target/rel incorrects (' + r.wa.cible + ' / ' + r.wa.rel + ')');
        }
    }

    await page.goto(SITE + '/pages/contact.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);
    const bloc = await page.$('.contact-direct');
    if (bloc) await bloc.screenshot({ path: 'E:/VyRixcoli/_dev/captures/wa-contact.png' });

    await page.goto(SITE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    const pied = await page.$('.footer-contact');
    if (pied) await pied.screenshot({ path: 'E:/VyRixcoli/_dev/captures/wa-pied.png' });

    console.log('\n  ' + (pb === 0 ? 'tout est correct' : pb + ' defaut(s)'));
    await nav.close();
    process.exit(pb === 0 ? 0 : 1);
})();
