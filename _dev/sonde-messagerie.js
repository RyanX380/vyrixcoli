const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    await page.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'demo-client@vyr.local', motDePasse: 'demo1234' }) });
    });
    await page.goto(SITE + '/pages/messagerie.html', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);

    const info = await page.evaluate(() => {
        const p = document.querySelector('#liste-conversations p');
        if (!p) return { erreur: 'paragraphe introuvable' };
        const cs = getComputedStyle(p);
        const r = p.getBoundingClientRect();
        const chaine = [];
        let n = p;
        while (n && n !== document.documentElement) {
            const c = getComputedStyle(n);
            const rr = n.getBoundingClientRect();
            chaine.push({
                el: n.tagName.toLowerCase() + '.' + String(n.className || '').split(' ').filter(Boolean).join('.'),
                display: c.display, visibility: c.visibility, opacity: c.opacity,
                couleur: c.color, taille: c.fontSize, hauteurPolice: c.lineHeight,
                rect: { y: Math.round(rr.y), h: Math.round(rr.height), l: Math.round(rr.width) },
                overflow: c.overflow, contentVisibility: c.contentVisibility, transform: c.transform
            });
            n = n.parentElement;
        }
        return {
            texte: p.textContent.slice(0, 40),
            styleDuParagraphe: {
                display: cs.display, visibility: cs.visibility, opacity: cs.opacity,
                couleur: cs.color, taillePolice: cs.fontSize, hauteurLigne: cs.lineHeight,
                position: cs.position, zIndex: cs.zIndex
            },
            rectParagraphe: { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height) },
            rectParagrapheDansViewport: r.top >= 0 && r.bottom <= window.innerHeight,
            chaine
        };
    });

    console.log(JSON.stringify(info, null, 1));
    await nav.close();
})();