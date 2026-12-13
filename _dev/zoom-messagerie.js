/* Capture ciblee : la liste des conversations vue par un client sans
   dossier. La capture pleine page, reduite, ne permettait pas de
   juger si le texte d'etat vide etait lisible ou seulement present. */

const { chromium } = require('playwright-core');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

(async () => {
    const navigateur = await chromium.launch({
        executablePath: EDGE,
        args: ['--headless=new', '--disable-gpu', '--hide-scrollbars']
    });
    const contexte = await navigateur.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR'
    });
    const page = await contexte.newPage();

    await page.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
        await fetch('/api/connexion', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'demo-client@vyr.local', motDePasse: 'demo1234' })
        });
    });

    for (const [nom, url] of [['messagerie', '/pages/messagerie.html'], ['mes-dossiers', '/pages/mes-dossiers.html']]) {
        await page.goto(SITE + url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(900);

        /* On cadre la zone de contenu, pas toute la page. */
        const zone = await page.$('.messagerie, #contenu-principal, .form-card, main');
        const chemin = 'E:/VyRixcoli/_dev/captures/zoom-' + nom + '.png';
        if (zone) await zone.screenshot({ path: chemin });
        else await page.screenshot({ path: chemin, clip: { x: 0, y: 300, width: 390, height: 500 } });

        /* Et on mesure ce que contient reellement la zone. */
        const info = await page.evaluate(() => {
            const principal = document.querySelector('.messagerie, #contenu-principal, .form-card, main');
            if (!principal) return null;
            const txt = principal.innerText.replace(/\s+/g, ' ').trim();
            const r = principal.getBoundingClientRect();
            return {
                hauteur: Math.round(r.height),
                largeur: Math.round(r.width),
                texte: txt.slice(0, 150),
                nbParagraphes: principal.querySelectorAll('p').length,
                nbBoutons: principal.querySelectorAll('button, a').length
            };
        });
        console.log('  ' + nom + ' : ' + JSON.stringify(info));
        console.log('     capture : ' + chemin);
    }

    await navigateur.close();
})();