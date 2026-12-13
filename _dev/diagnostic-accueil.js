const { chromium } = require('playwright-core');
const fs = require('fs');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
        offline: false, latency: 150,
        downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8
    });

    /* Chaque requete, avec son poids et son instante d'arrivee. */
    const reqs = [];
    const t0 = Date.now();
    page.on('response', async r => {
        try {
            const h = r.headers();
            let ko = 0;
            try { ko = (await r.body()).length; } catch (e) { ko = parseInt(h['content-length'] || '0', 10); }
            reqs.push({ ms: Date.now() - t0, ko: Math.round(ko / 1024), url: r.url().replace(SITE, '') });
        } catch (e) {}
    });

    await page.goto(SITE + '/', { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(1500);

    reqs.sort((a, b) => b.ko - a.ko);
    console.log('\n=== PAR REQUETE (Fast 3G, arrivee la plus tardive d abord) ===\n');
    reqs.slice().reverse().forEach(r => {
        console.log('  ' + String(r.ms).padStart(5) + ' ms  ' + String(r.ko).padStart(4) + ' Ko  ' + r.url);
    });

    const paints = await page.evaluate(() => {
        const p = performance.getEntriesByType('paint');
        const lcp = performance.getEntriesByType('largest-contentful-paint');
        const res = performance.getEntriesByType('resource')
            .map(r => ({ nom: r.name.split('/').pop(), debut: Math.round(r.startTime), fin: Math.round(r.responseEnd) }))
            .sort((a, b) => b.fin - a.fin).slice(0, 5);
        return {
            fcp: p.find(x => x.name === 'first-contentful-paint') ? Math.round(p.find(x => x.name === 'first-contentful-paint').startTime) : null,
            ressources: res
        };
    });
    console.log('\n  premier ecran visible : ' + paints.fcp + ' ms');
    console.log('  dernieres reponses    :');
    paints.ressources.forEach(r => console.log('    ' + String(r.fin).padStart(5) + ' ms  ' + r.nom));

    await nav.close();

    /* Le HTML de l'accueil, mesure. */
    const html = fs.readFileSync('E:/VyRixcoli/index.html', 'utf8');
    const styles = (html.match(/<link[^>]*stylesheet[^>]*>/gi) || []);
    const scripts = (html.match(/<script[^>]*src=[^>]*>/gi) || []);
    console.log('\n=== INDEX.HTML ===');
    console.log('  taille            : ' + Math.round(Buffer.byteLength(html) / 1024) + ' Ko');
    console.log('  feuilles de style : ' + styles.length);
    styles.forEach(s => console.log('    ' + s.slice(0, 95)));
    console.log('  scripts externes  : ' + scripts.length);
    console.log('  images <img>      : ' + (html.match(/<img[^>]*>/gi) || []).length);
    console.log('  images en fond CSS : ' + (html.match(/background(-image)?:\s*url/gi) || []).length);
})();
