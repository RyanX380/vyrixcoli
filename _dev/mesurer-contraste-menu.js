/* La barre de navigation est en verre : fond blanc a 55 %, flou 16 px.
   Le contenu qui passe dessous traverse donc, flou. Si du texte
   marine se retrouve sur un aplat orange flou, sa lisibilite chute.

   On mesure le contraste reel de chaque lien, a plusieurs positions de
   defilement, en echantillonnant les pixels derriere le texte — et non
   en supposant que le fond est blanc.

   Regle visee : 4,5:1 pour un texte normal. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

/* Les etapes de defilement : c'est la que le probleme se voit. */
const POSITIONS = [0, 120, 260, 400, 560, 720];

async function contraste(page) {
    return await page.evaluate(() => {
        const L = (c) => {
            const [r, g, b] = c.map(v => {
                v /= 255;
                return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ratio = (a, b) => {
            const l1 = L(a), l2 = L(b);
            return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);

        /* Le fond reel, tel qu'il est compose : on additionne le fond du
           menu et celui de ce qui passe dessous, comme le navigateur
           le fait — le verre etant a 55 %. */
        const barre = document.querySelector('.main-nav');
        const bb = barre.getBoundingClientRect();
        const cs = getComputedStyle(barre);
        const verre = parse(cs.backgroundColor);
        const alpha = parseFloat((cs.backgroundColor.match(/[\d.]+\)$/) || ['0'])[0]) || 0.55;

        /* Ce qui est peint sous le lien, dans son rectangle. */
        const sous = document.elementFromPoint(bb.right - 20, bb.top + bb.height / 2);

        const resultat = [];
        for (const lien of barre.querySelectorAll('.nav-link, .btn-user, .burger')) {
            const b = lien.getBoundingClientRect();
            if (b.width === 0 || b.height === 0) continue;
            if (b.right < bb.left || b.left > bb.right) continue;

            const texte = getComputedStyle(lien).color;
            const cTexte = parse(texte);
            const aTexte = parseFloat((texte.match(/[\d.]+\)$/) || ['1'])[0]);

            /* On cherche le fond reellement visible derriere le texte. */
            let fondPage = [255, 255, 255];
            const x = Math.round(b.left + b.width / 2);
            const y = Math.round(b.top + b.height / 2);
            for (const e of document.elementsFromPoint(x, y)) {
                const c = getComputedStyle(e);
                const f = parse(c.backgroundColor);
                const a = parseFloat((c.backgroundColor.match(/[\d.]+\)$/) || ['0'])[0]);
                if (a > 0.9) { fondPage = f; break; }
                if (a > 0) { fondPage = f.map((v, i) => v * a + fondPage[i] * (1 - a)); }
            }

            /* Composition du verre par-dessus. */
            const compose = verre.map((v, i) => v * alpha + fondPage[i] * (1 - alpha));
            const ratioFinal = ratio(cTexte, compose);

            resultat.push({
                texte: (lien.textContent || '').trim().slice(0, 14),
                ratio: Math.round(ratioFinal * 100) / 100
            });
        }
        return { liens: resultat, defilement: Math.round(window.scrollY) };
    });
}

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

    let pire = 99, pireOu = null;

    for (const url of ['/pages/mes-dossiers.html', '/', '/pages/tableau-de-bord.html', '/pages/nouveau-dossier.html']) {
        await page.goto(SITE + url, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(800);

        console.log('\n=== ' + url + ' ===');
        for (const y of POSITIONS) {
            await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y);
            await page.waitForTimeout(450);
            const r = await contraste(page);
            const ligne = r.liens.map(l => l.texte + ' ' + l.ratio.toFixed(2)).join('  ');
            const sousSeuil = r.liens.filter(l => l.ratio < 4.5);
            const drapeaux = sousSeuil.map(l => l.texte + ' ' + l.ratio.toFixed(2)).join(', ');
            console.log('  defilement ' + String(r.defilement).padStart(4) +
                '  ' + ligne + (drapeaux ? '   <<< SOUS 4,5 : ' + drapeaux : ''));
            for (const l of r.liens) {
                if (l.ratio < pire) { pire = l.ratio; pireOu = url + ' — ' + l.texte; }
            }
            if (y === POSITIONS[1]) {
                await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/nav-defile.png', clip: { x: 700, y: 0, width: 740, height: 80 } });
            }
        }
    }

    console.log('\n=== PIRE CAS ===');
    console.log('  contraste le plus bas : ' + pire.toFixed(2) + ':1   (' + pireOu + ')');
    console.log('  seuil recommande      : 4,5:1');
    console.log('  ' + (pire >= 4.5 ? 'conforme partout' : 'NON CONFORME — le menu perd sa lisibilite en defilant'));

    await nav.close();
})();
