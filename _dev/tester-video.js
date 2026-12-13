/* Test : Playwright peut-il enregistrer la page en video ?

   C'est une fonction native de Playwright, deja presente dans la
   bibliotheque installee. Ce test verifie qu'elle fonctionne avec le
   Edge de la machine, et mesure le fichier produit. */

const { chromium } = require('playwright-core');
const fs = require('node:fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SORTIE = 'E:/VyRixcoli/_dev/captures/video-test';

(async () => {
    if (fs.existsSync(SORTIE)) fs.rmSync(SORTIE, { recursive: true, force: true });
    fs.mkdirSync(SORTIE, { recursive: true });

    const nav = await chromium.launch({
        executablePath: EDGE,
        args: ['--headless=new', '--disable-gpu', '--hide-scrollbars']
    });

    const ctx = await nav.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        recordVideo: { dir: SORTIE, size: { width: 390, height: 844 } }
    });

    const page = await ctx.newPage();
    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);

    /* Quelques gestes, pour que la video montre quelque chose. */
    await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'smooth' }));
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await page.waitForTimeout(1200);

    /* La video n'est écrite qu'a la fermeture du contexte. */
    await ctx.close();
    await nav.close();

    const fichiers = fs.readdirSync(SORTIE);
    console.log('\n=== FICHIERS PRODUITS ===\n');
    if (!fichiers.length) {
        console.log('  aucun — l enregistrement video ne fonctionne pas ici');
        process.exit(1);
    }
    for (const f of fichiers) {
        const ko = Math.round(fs.statSync(SORTIE + '/' + f).size / 1024);
        console.log('  ' + f + '   ' + ko + ' Ko');
    }
    console.log('\n  dossier : ' + SORTIE);
})();
