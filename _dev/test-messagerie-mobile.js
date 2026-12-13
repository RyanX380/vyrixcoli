/* Verifie le parcours messagerie sur telephone, avec de vraies
   donnees : un client, un transitaire, une demande acceptee, des
   messages des deux cotes.

   Sans donnees, la liste reste vide et le defaut passe inapercu :
   c'est precisement ce qui s'etait produit. */

const { chromium } = require('playwright-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';

(async () => {
    const nav = await chromium.launch({ executablePath: EDGE, args: ['--headless=new', '--disable-gpu', '--hide-scrollbars'] });

    /* --- 1. on fabrique un dossier reellement discussé --- */
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });

    const ids = await page.evaluate(async () => {
        const S = 'msg' + Date.now();
        const client = await fetch('/api/inscription', {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'client', nom: 'Awa Test', email: S + 'a@vif.sn', motDePasse: 'motdepasse123', pays: 'SN' })
        }).then(r => r.json());

        /* On cree le transitaire dans une autre session pour rester
           coherent : un client ne peut pas s'inscrire transitaire. */
        const tr = await fetch('/api/inscription', {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'transitaire', nom: 'Trans Test', email: S + 't@vif.sn', motDePasse: 'motdepasse123', societe: 'Trans Test SARL', paysCouverts: ['SN'] })
        }).then(r => r.json());

        return { clientId: client.utilisateur.id, transId: tr.utilisateur.id, emailC: S + 'a@vif.sn', emailT: S + 't@vif.sn' };
    });

    const dossier = await page.evaluate(async i => {
        await fetch('/api/deconnexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: i.emailC, motDePasse: 'motdepasse123' }) });

        const d = await fetch('/api/dossiers', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ colis: { type: 'standard', valeur: 150000, paysDestination: 'SN' }, coordonnees: { nom: 'Awa', ville: 'Dakar' } }) }).then(r => r.json());

        await fetch('/api/dossiers/' + d.dossier.id + '/demandes', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transitaireId: i.transId }) });
        return d.dossier.id;
    }, ids);

    await page.evaluate(async i => {
        await fetch('/api/deconnexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: i.emailT, motDePasse: 'motdepasse123' }) });
        const dem = await fetch('/api/dossiers/' + i.dossier + '/demandes', { credentials: 'same-origin' }).then(r => r.json());
        await fetch('/api/demandes/' + dem.demandes[0].id + '/reponse', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accepter: true }) });
    }, { ...ids, dossier });

    await page.evaluate(async i => {
        await fetch('/api/deconnexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: i.emailC, motDePasse: 'motdepasse123' }) });
        await fetch('/api/dossiers/' + i.dossier + '/messages', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ texte: 'Bonjour, mon colis de 150 000 FCFA, quand arrive-t-il ?' }) });
    }, { ...ids, dossier });

    /* --- 2. le parcours, écran par écran --- */
    const etapes = [];
    async function lire(intitule) {
        const m = await page.evaluate(() => {
            const liste = document.getElementById('liste-conversations');
            const fil = document.getElementById('fil-discussion');
            const lb = liste.getBoundingClientRect();
            return {
                listeVisible: getComputedStyle(liste).display !== 'none',
                listeHauteur: Math.round(lb.height),
                conversations: liste.querySelectorAll('.messagerie-conversation').length,
                listeTexte: liste.innerText.replace(/\s+/g, ' ').trim().slice(0, 60),
                filVisible: fil && getComputedStyle(fil).display !== 'none',
                bulles: fil ? fil.querySelectorAll('.bulle').length : 0,
                boutonRetour: !!(fil && fil.querySelector('.messagerie-retour')),
                debordement: document.documentElement.scrollWidth - document.documentElement.clientWidth
            };
        });
        etapes.push({ intitule, ...m });
        return m;
    }

    await page.goto(SITE + '/pages/messagerie.html', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    const e1 = await lire('1. arrival sur la messagerie');
    await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/mob-1-liste.png' });

    await page.evaluate(() => {
        const c = document.querySelector('.messagerie-conversation');
        if (c) c.click();
    });
    await page.waitForTimeout(800);
    const e2 = await lire('2. conversation ouverte');
    await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/mob-2-fil.png' });

    await page.evaluate(() => {
        const b = document.querySelector('.messagerie-retour');
        if (b) b.click();
    });
    await page.waitForTimeout(600);
    const e3 = await lire('3. retour a la liste');
    await page.screenshot({ path: 'E:/VyRixcoli/_dev/captures/mob-3-retour.png' });

    console.log('\n=== MESSAGERIE SUR TELEPHONE (390 x 844) ===\n');
    for (const e of etapes) {
        console.log('  ' + e.intitule);
        console.log('    liste visible : ' + e.listeVisible + '  hauteur ' + e.listeHauteur +
                    '  conversations ' + e.conversations);
        console.log('    texte liste   : ' + (e.listeTexte || '(vide)'));
        console.log('    fil visible   : ' + e.filVisible + '  bulles ' + e.bulles +
                    '  bouton retour ' + e.boutonRetour);
        console.log('    debordement   : ' + e.debordement);
    }

    const ok = e1.listeVisible && e1.conversations >= 1 &&
               e2.filVisible && e2.bulles >= 1 && e2.boutonRetour &&
               e3.listeVisible;
    console.log('\n  parcours complet : ' + (ok ? 'OK' : 'ECHEC'));

    await nav.close();
    process.exit(ok ? 0 : 1);
})();