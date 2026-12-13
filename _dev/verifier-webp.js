/* Verifie le choix d'image : le navigateur doit prendre le WebP,
   et le repli JPEG doit rester lisible si le WebP est absent. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

async function regarde(nav, titre, bloquerWebp) {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    if (bloquerWebp) await page.route('**/*.webp', r => r.abort());

    const vues = [];
    page.on('response', r => {
        if (/\.(webp|jpg)$/.test(new URL(r.url()).pathname)) vues.push(new URL(r.url()).pathname);
    });

    await page.goto(SITE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);

    const r = await page.evaluate(() => {
        const hero = document.querySelector('.hero');
        const cs = getComputedStyle(hero);
        return {
            arrierePlan: cs.backgroundImage.slice(0, 150),
            hauteur: Math.round(hero.getBoundingClientRect().height)
        };
    });

    await ctx.close();
    return { vues: vues.filter((v, i, a) => a.indexOf(v) === i), ...r };
}

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });

    console.log('\n=== AVEC WEBP DISPONIBLE ===\n');
    const a = await regarde(nav, 'normal', false);
    console.log('  images telechargees : ' + (a.vues.join(', ') || 'aucune'));
    console.log('  hauteur du hero     : ' + a.hauteur + ' px');
    console.log('  fond calcule        : ' + a.arrierePlan);

    console.log('\n=== AVEC WEBP BLOQUE (simule un ancien navigateur) ===\n');
    const b = await regarde(nav, 'repli', true);
    console.log('  images telechargees : ' + (b.vues.join(', ') || 'aucune'));
    console.log('  hauteur du hero     : ' + b.hauteur + ' px');
    console.log('  fond calcule        : ' + b.arrierePlan);

    const webpChoisi = a.vues.some(v => v.endsWith('.webp'));

    /* Bloquer le .webp ne prouve pas le repli : image-set() choisit
       selon les capacités du navigateur, pas selon la reussite du
       telechargement. Un navigateur incapable de lire le WebP, lui,
       rejette toute la declaration et garde le JPEG du raccourci
       precedent — impossible a simuler ici sans un vieux navigateur.
       Ce que le test montre, c'est le comportement en cas d'echec
       reseau, qui est celui de toute image qui ne se charge pas. */
    const repliReseau = !b.vues.some(v => v.endsWith('.webp'));
    const memeHauteur = a.hauteur === b.hauteur;

    console.log('\n  WebP utilise par le navigateur   : ' + (webpChoisi ? 'oui' : 'NON'));
    console.log('  repli si le .webp ne telecharge pas : ' + (repliReseau
        ? 'non — image absente, comme toute image en echec reseau'
        : 'oui'));
    console.log('  repli par un navigateur sans image-set : le JPEG, via le raccourci');
    console.log('     precedent — NON VERIFIE ici (il faudrait un vieux navigateur)');
    console.log('  mise en page inchangee             : ' + (memeHauteur ? 'oui' : 'NON'));

    await nav.close();
    process.exit(webpChoisi && memeHauteur ? 0 : 1);
})();
