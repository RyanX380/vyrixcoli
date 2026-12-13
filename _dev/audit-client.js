/* Deuxieme passe : les pages vues par un client.
   La premiere passait en session transitaire, si bien que les pages
   client etaient toutes refusees — les captures ne montraient que la
   page « Acces non autorise », et j'aurais conclu a tort qu'elles etaient
   vides. */

const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';
const SORTIE = 'E:/VyRixcoli/_dev/captures';

const PAGES_CLIENT = [
    ['mes-dossiers', '/pages/mes-dossiers.html'],
    ['nouveau-dossier', '/pages/nouveau-dossier.html'],
    ['favoris', '/pages/favoris.html'],
    ['messagerie', '/pages/messagerie.html'],
    ['notifications', '/pages/notifications.html'],
    ['compte', '/pages/compte.html'],
    ['connexion', '/pages/connexion.html']
];

const APPAREILS = [
    { nom: 'iPhone SE', largeur: 320, hauteur: 568, echelle: 2 },
    { nom: 'iPhone 12', largeur: 390, hauteur: 844, echelle: 3 }
];

(async () => {
    fs.mkdirSync(SORTIE, { recursive: true });
    const navigateur = await chromium.launch({
        executablePath: EDGE,
        args: ['--headless=new', '--disable-gpu', '--hide-scrollbars']
    });

    const rapport = [];

    for (const appareil of APPAREILS) {
        const contexte = await navigateur.newContext({
            viewport: { width: appareil.largeur, height: appareil.hauteur },
            deviceScaleFactor: appareil.echelle,
            isMobile: true, hasTouch: true, locale: 'fr-FR'
        });
        const page = await contexte.newPage();

        const erreurs = [];
        page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text().slice(0, 100)); });

        await page.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });
        await page.evaluate(async () => {
            await fetch('/api/connexion', {
                method: 'POST', credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: 'demo-client@vyr.local', motDePasse: 'demo1234' })
            });
        });

        for (const [nom, url] of PAGES_CLIENT) {
            erreurs.length = 0;
            await page.goto(SITE + url, { waitUntil: 'networkidle' });
            await page.waitForTimeout(700);

            const m = await page.evaluate(() => {
                const h = document.documentElement;
                const coupables = [];
                for (const e of document.body.querySelectorAll('*')) {
                    const r = e.getBoundingClientRect();
                    if (r.width === 0) continue;
                    const d = Math.round(r.right - h.clientWidth);
                    if (d > 2) {
                        coupables.push({
                            el: e.tagName.toLowerCase() +
                                (typeof e.className === 'string' && e.className
                                    ? '.' + e.className.split(' ').filter(Boolean)[0] : ''),
                            de: d
                        });
                    }
                }
                const petites = [];
                for (const e of document.querySelectorAll('a, button, input[type=submit]')) {
                    const r = e.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) continue;
                    if (r.height < 32 && (e.textContent || '').trim().length > 0) {
                        petites.push((e.textContent || '').trim().slice(0, 20) + ' (' + Math.round(r.height) + 'px)');
                    }
                }
                return {
                    titre: document.title.split(/[—-]/)[0].trim(),
                    refusee: /refuse/i.test(document.title),
                    hauteurPage: h.scrollHeight,
                    debordement: h.scrollWidth - h.clientWidth,
                    nbCoupables: coupables.length, coupables: coupables.slice(0, 4),
                    nbPetites: petites.length, petites: petites.slice(0, 4)
                };
            });

            rapport.push({ appareil: appareil.nom, page: nom, ...m, erreurs: erreurs.slice() });
            await page.screenshot({
                path: path.join(SORTIE, `${appareil.largeur}c-${nom}.png`), fullPage: true
            });
        }
        await contexte.close();
    }

    await navigateur.close();

    console.log('\n=== PAGES CLIENT ===\n');
    let pb = 0;
    for (const l of rapport) {
        if (l.refusee) { console.log('  ' + l.appareil + ' / ' + l.page + ' : REFUSEE'); pb++; continue; }
        const marque = (l.debordement > 2 || l.nbCoupables > 0) ? '  <<<' : '';
        if (marque) pb++;
        console.log('  ' + (l.appareil + ' / ' + l.page).padEnd(34) +
            ' debord=' + l.debordement + '  coupables=' + l.nbCoupables +
            '  hautes=' + l.hauteurPage +
            (l.nbPetites ? '  [cibles ' + l.nbPetites + ' < 32px]' : '') + marque);
    }
    console.log('\n  ' + rapport.length + ' mesures, ' + pb + ' probleme(s)');
    fs.writeFileSync(SORTIE + '/audit-client.json', JSON.stringify(rapport, null, 2), 'utf8');
})();