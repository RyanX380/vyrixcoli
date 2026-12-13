/* Verifie le simulateur contre l'exemple chiffre de la brochure de la
   Douane beninoise, page 27.

   L'exemple officiel :
     Valeur en douane      1 000 000 FCFA
     Code SH               1905.20.00.00 (pain d'epices)
     Origine                pays tiers
     Droit de douane       20 %        ->  200 000
     PCS  0,8 %                        ->    8 000
     PC   0,5 %                        ->    5 000
     RS   1 %                          ->   10 000
     PS   0,2 %                        ->    2 000
     RAU  0,5 %                        ->    5 000

   On reproduit ce calcul avec le code du site et on compare poste par
   poste. C'est le seul moyen de savoir si la nouvelle formule tient. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

/* Base de l'exemple officiel, tous postes cumules. */
const ATTENDU = {
    dd: 200000,
    rs: 10000,
    rau: 5000,
    aib: 10000,      /* 1 % — la brochure ne le chiffre pas dans cet exemple,
                        mais le taux est publie ; on le verifie a part */
    tva: 0,          /* non chiffre dans l'exemple */
    total: null
};

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();

    await page.goto(SITE + '/pages/simulateur.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(700);

    /* Remplissage du formulaire : Benin, origine UEMOA, 1 000 000, DD 20 %. */
    await page.selectOption('#pays', 'BJ');
    await page.selectOption('#origine', 'uemoa');
    await page.fill('#valeur', '1000000');
    await page.fill('#droit-douane', '20');
    await page.fill('#poids', '0');
    await page.click('#form-simulateur button[type=submit]');
    await page.waitForTimeout(900);

    const r = await page.evaluate(() => {
        const lignes = [];
        for (const tr of document.querySelectorAll('#detail tr')) {
            const tds = tr.querySelectorAll('td');
            if (tds.length < 2) continue;
            lignes.push({
                poste: tds[0].textContent.trim(),
                montant: tds[1].textContent.trim()
            });
        }
        return {
            total: document.getElementById('total-estime').textContent.trim(),
            lignes
        };
    });

    console.log('\n=== SIMULATION : 1 000 000 FCFA, Benin, origine UEMOA, DD 20 % ===\n');
    console.log('  ' + r.total + '\n');
    for (const l of r.lignes) {
        console.log('    ' + l.poste.padEnd(52) + l.montant);
    }

    /* Verification poste par poste. */
    const trouve = (debut) => r.lignes.find(l => l.poste.startsWith(debut));
    const nombre = (s) => parseInt(String(s).replace(/[^\d]/g, ''), 10) || 0;

    console.log('\n=== CONTROLE CONTRE LA BROCHURE (page 27) ===\n');

    const verifs = [
        ['Droits de douane', nombre(trouve('Droits de douane') && trouve('Droits de douane').montant), 200000],
        ['PCS a 0,8 %', nombre(trouve('Prélèvement Comm. de Solidarité') && trouve('Prélèvement Comm. de Solidarité').montant), 8000],
        ['Redevance Statistique a 1 %', nombre(trouve('Redevance Statistique') && trouve('Redevance Statistique').montant), 10000],
        ['RAU a 0,5 %', nombre(trouve('Redevance d') && trouve('Redevance d\'Aménagement').montant), 5000],
        ['AIB a 1 %', nombre(trouve('Acompte assis') && trouve('Acompte assis').montant), 10000]
    ];

    let pb = 0;
    for (const [nom, obtenu, attendu] of verifs) {
        const ok = obtenu === attendu;
        if (!ok) pb++;
        console.log('  ' + (ok ? 'OK  ' : 'KO  ') + nom.padEnd(30) +
            String(obtenu).padStart(9) + '   attendu ' + String(attendu).padStart(9));
    }

    /* Le prélèvement doit suivre l'origine, pas le pays. */
    console.log('\n=== LE PRELEVEMENT SUIT-IL L ORIGINE ? ===\n');
    for (const [origine, attendu] of [['uemoa', 'Solidarité'], ['cedeao', 'Communaute'], ['ue', 'de Solidarité'], ['autres', null]]) {
        await page.selectOption('#origine', origine);
        await page.click('#form-simulateur button[type=submit]');
        await page.waitForTimeout(350);
        const lignes = await page.evaluate(() =>
            Array.from(document.querySelectorAll('#detail tr')).map(tr => {
                const t = tr.querySelectorAll('td');
                return t.length > 1 ? t[0].textContent.trim() : '';
            }));
        const prel = lignes.find(l => l.startsWith('Prélèvement'));
        const ok = attendu ? !!prel && prel.indexOf(attendu) >= 0 : !prel;
        if (!ok) pb++;
        console.log('  ' + (ok ? 'OK  ' : 'KO  ') + origine.padEnd(9) +
            (prel ? prel : 'aucun prélèvement'));
    }

    console.log('\n  ' + (pb === 0 ? 'le calcul est conforme' : pb + ' écart(s)'));
    await nav.close();
    process.exit(pb === 0 ? 0 : 1);
})();
