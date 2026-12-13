/* Rend les SVG en PNG et en capture, pour les comparer a l'original.
   Le navigateur sait dessiner le SVG ; Pillow, non. */

const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SORTIE = 'E:/VyRixcoli/_dev/captures';

const TACHES = [
    ['logo-orbite', 'E:/VyRixcoli/images/logo-orbite.svg', 360, '#ffffff'],
    ['logo-orbite-sombre', 'E:/VyRixcoli/images/logo-orbite-sombre.svg', 360, '#0A1A3A'],
    ['favicon-64', 'E:/VyRixcoli/images/favicon.svg', 64, '#dde4ef'],
    ['favicon-256', 'E:/VyRixcoli/images/favicon.svg', 256, '#dde4ef']
];

(async () => {
    fs.mkdirSync(SORTIE, { recursive: true });
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });

    for (const [nom, fichier, taille, fond] of TACHES) {
        if (!fs.existsSync(fichier)) { console.log('  absent : ' + fichier); continue; }
        const svg = fs.readFileSync(fichier, 'utf8');
        const html = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;padding:0;background:${fond};display:grid;place-items:center;height:100vh}
img{width:${taille}px;height:${taille}px;display:block}</style>
<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`;

        const ctx = await nav.newContext({ viewport: { width: taille + 80, height: taille + 80 }, deviceScaleFactor: 2 });
        const page = await ctx.newPage();
        await page.setContent(html, { waitUntil: 'networkidle' });
        await page.waitForTimeout(400);

        const png = path.join(SORTIE, 'rendu-' + nom + '.png');
        await page.screenshot({ path: png });
        console.log('  ' + nom + ' -> ' + png + '  (' + Math.round(fs.statSync(png).size / 1024) + ' Ko)');
        await ctx.close();
    }

    await nav.close();
})();
