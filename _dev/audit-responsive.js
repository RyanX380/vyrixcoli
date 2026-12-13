/* Audit visuel et responsive, avec un vrai navigateur pilote.
   ------------------------------------------------------------
   Jusqu'ici je mesurais des geometries sans voir le resultat, et je
   n'avais aucun moyen de ببLe rendu sur telephone. Ici, Edge est lance
   directement (il est deja installe sur la machine) avec une fenetre
   de la taille d'un telephone : les media queries, les images et les
   polices se composent exactement comme sur l'appareil.

   playwright-core pilote le navigateur existant : rien n'est
   telecharge. */

const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';
const SORTIE = 'E:/VyRixcoli/_dev/captures';

const APPAREILS = [
    { nom: 'iPhone SE', largeur: 320, hauteur: 568, echelle: 2, tactile: true },
    { nom: 'iPhone 12', largeur: 390, hauteur: 844, echelle: 3, tactile: true },
    { nom: 'Pixel 7', largeur: 412, hauteur: 915, echelle: 2.6, tactile: true },
    { nom: 'iPad', largeur: 768, hauteur: 1024, echelle: 2, tactile: true },
    { nom: 'portable', largeur: 1280, hauteur: 800, echelle: 1, tactile: false }
];

const PAGES = [
    ['accueil', '/'],
    ['connexion', '/pages/connexion.html'],
    ['guide', '/pages/guide.html'],
    ['simulateur', '/pages/simulateur.html'],
    ['suivi', '/pages/suivi.html'],
    ['a-propos', '/pages/a-propos.html'],
    ['contact', '/pages/contact.html'],
    ['confidentialite', '/pages/confidentialite.html'],
    ['mentions-legales', '/pages/mentions-legales.html'],
    ['mes-dossiers', '/pages/mes-dossiers.html'],
    ['nouveau-dossier', '/pages/nouveau-dossier.html'],
    ['favoris', '/pages/favoris.html'],
    ['messagerie', '/pages/messagerie.html'],
    ['notifications', '/pages/notifications.html'],
    ['compte', '/pages/compte.html'],
    ['tableau-de-bord', '/pages/tableau-de-bord.html'],
    ['dossiers-recus', '/pages/dossiers-recus.html'],
    ['abonnement', '/pages/abonnement.html'],
    ['profil-transitaire', '/pages/profil-transitaire.html']
];

const COMPTES = {
    client: { email: 'alice.finale@vif.sn', motDePasse: 'motdepasse123' },
    transitaire: { email: 'tara.verif2@vif.sn', motDePasse: 'motdepasse123' }
};

(async () => {
    fs.mkdirSync(SORTIE, { recursive: true });

    const navigateur = await chromium.launch({
        executablePath: EDGE,
        args: ['--headless=new', '--disable-gpu', '--hide-scrollbars']
    });

    const rapport = [];
    const capturer = process.argv.includes('--captures');

    for (const appareil of APPAREILS) {
        const contexte = await navigateur.newContext({
            viewport: { width: appareil.largeur, height: appareil.hauteur },
            deviceScaleFactor: appareil.echelle,
            isMobile: appareil.tactile,
            hasTouch: appareil.tactile,
            locale: 'fr-FR'
        });
        const page = await contexte.newPage();

        const erreurs = [];
        page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text().slice(0, 120)); });
        page.on('pageerror', e => erreurs.push('JS: ' + e.message.slice(0, 120)));

        /* On se connecte pour que les pages protegees soient visibles. */
        await page.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });
        await page.evaluate(async c => {
            await fetch('/api/connexion', {
                method: 'POST', credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c)
            });
        }, COMPTES.transitaire);

        for (const [nom, url] of PAGES) {
            erreurs.length = 0;
            await page.goto(SITE + url, { waitUntil: 'networkidle' });
            await page.waitForTimeout(700);

            const m = await page.evaluate(() => {
                const h = document.documentElement;
                const debord = h.scrollWidth - h.clientWidth;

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

                /* Elements fixes ou collants qui sortent de l'ecran. */
                const fixes = [];
                for (const e of document.querySelectorAll('body *')) {
                    const cs = getComputedStyle(e);
                    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
                    const r = e.getBoundingClientRect();
                    if (r.width === 0) continue;
                    const d = Math.round(r.right - h.clientWidth);
                    if (d > 2) fixes.push({ el: e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0], de: d });
                }

                /* Texte qui deborde de son contenant, sans point de suspension. */
                const debordeTexte = [];
                for (const e of document.querySelectorAll('h1, h2, h3, p, a, button, label, span')) {
                    if (e.children.length > 0) continue;
                    const cs = getComputedStyle(e);
                    if (cs.overflow === 'visible' && cs.whiteSpace === 'nowrap' &&
                        e.scrollWidth > e.clientWidth + 2) {
                        debordeTexte.push((e.textContent || '').trim().slice(0, 30));
                    }
                }

                /* Touches trop petites pour un doigt (recommandation : 44 px). */
                const petites = [];
                for (const e of document.querySelectorAll('a, button, input[type=submit]')) {
                    const r = e.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) continue;
                    if (r.height < 32 && (e.textContent || '').trim().length > 0) {
                        petites.push((e.textContent || '').trim().slice(0, 22) + ' (' + Math.round(r.height) + 'px)');
                    }
                }

                return {
                    titre: document.title.split(/[—-]/)[0].trim(),
                    h1: (document.querySelector('h1') || {}).textContent ? document.querySelector('h1').textContent.trim().slice(0, 40) : null,
                    hauteurPage: h.scrollHeight,
                    debordement: debord,
                    coupables: coupables.slice(0, 5),
                    nbCoupables: coupables.length,
                    fixes,
                    debordeTexte: debordeTexte.slice(0, 4),
                    petites: petites.slice(0, 4),
                    nbPetites: petites.length
                };
            });

            rapport.push({ appareil: appareil.nom, page: nom, ...m, erreurs: erreurs.slice() });

            if (capturer && (appareil.largeur === 390 || appareil.largeur === 320)) {
                const fichier = path.join(SORTIE, `${appareil.largeur}-${nom}.png`);
                await page.screenshot({ path: fichier, fullPage: true });
            }
        }

        await contexte.close();
    }

    await navigateur.close();

    /* ---------- Affichage ---------- */
    const parAppareil = {};
    for (const a of APPAREILS) {
        const lignes = rapport.filter(r => r.appareil === a.nom);
        parAppareil[a.nom] = {
            pages: lignes.length,
            debordement: lignes.filter(r => r.debordement > 2).map(r => r.page + ' +' + r.debordement),
            coupables: lignes.filter(r => r.nbCoupables > 0).map(r => r.page + ' : ' + JSON.stringify(r.coupables)),
            fixes: lignes.filter(r => r.fixes.length).map(r => r.page + ' : ' + JSON.stringify(r.fixes)),
            texteDeborde: lignes.filter(r => r.debordeTexte.length).map(r => r.page + ' : ' + r.debordeTexte.join(' | ')),
            petites: lignes.filter(r => r.nbPetites > 0).map(r => r.page + ' : ' + r.petites.join(' | ')),
            erreurs: lignes.filter(r => r.erreurs.length).map(r => r.page + ' : ' + r.erreurs[0])
        };
    }

    console.log('\n=== AUDIT RESPONSIVE ===\n');
    for (const nom in parAppareil) {
        const a = parAppareil[nom];
        const pb = a.debordement.length + a.coupables.length + a.fixes.length;
        console.log('  ' + nom + ' — ' + a.pages + ' pages, ' + pb + ' probleme(s) de largeur');
        if (a.debordement.length) { console.log('      debordement : ' + a.debordement.join(', ')); }
        if (a.coupables.length) { console.log('      coupables   : ' + a.coupables.join(' | ')); }
        if (a.fixes.length) { console.log('      fixes       : ' + a.fixes.join(' | ')); }
        if (a.texteDeborde.length) { console.log('      texte       : ' + a.texteDeborde.join(' | ')); }
        if (a.petites.length) { console.log('      cibles <32px: ' + a.petites.join(' | ')); }
        if (a.erreurs.length) { console.log('      erreurs     : ' + a.erreurs.join(' | ')); }
        console.log('');
    }

    fs.writeFileSync('E:/VyRixcoli/_dev/captures/audit.json', JSON.stringify(rapport, null, 2), 'utf8');
    console.log('  rapport complet : _dev/captures/audit.json');
    if (capturer) console.log('  captures        : _dev/captures/');
})();