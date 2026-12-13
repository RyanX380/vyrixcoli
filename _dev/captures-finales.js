const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const PAGES = [['accueil', '/'], ['contact', '/pages/contact.html']];

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    for (const [nom, url] of PAGES) {
        await page.goto('http://localhost:3000' + url, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/final-' + nom + '.png' });
        const t = await page.evaluate(() => {
            const h = document.querySelector('h1');
            return h ? h.textContent.trim().slice(0, 40) : 'pas de titre';
        });
        console.log('  ' + nom + ' : « ' + t + ' »');
    }

    console.log('  captures : _dev/captures/final-accueil.png, final-contact.png');
    await nav.close();
})();
