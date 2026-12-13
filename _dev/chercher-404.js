const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu'] });
    const ctx = await nav.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    const manques = [];
    page.on('response', r => { if (r.status() >= 400) manques.push(r.status() + '  ' + r.url()); });
    page.on('requestfailed', r => manques.push('ECHEC  ' + r.url() + '  (' + (r.failure() || {}).errorText + ')'));

    await page.goto('http://localhost:3000/pages/connexion.html', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    console.log('\n=== requetes en echec sur connexion.html ===');
    if (!manques.length) console.log('  aucune');
    manques.forEach(m => console.log('  ' + m));

    await nav.close();
})();