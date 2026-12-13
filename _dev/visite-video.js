/* ============================================================
   VyRixcoli — visite filmée du site
   ------------------------------------------------------------
   Enregistre l'écran du site en video, sur la taille d'un telephone,
   en parcourant toutes les fonctions. Une video par chapitre : dix
   minutes d'une traite sont fastidiennes, six courts chapitres se
   regardent.

   Chaque étape porte une légende incrustée dans l'image. C'est un
   bandeau posé dans la page elle-même : il apparait donc dans la
   video, sans avoir à manipuler l'image apres coup. Le spectateur sait
   ce qu'il regarde sans avoir à deviner.

   Toutes les données sont réelles — comptes, dossier, demande
   acceptee, messages — sinon les écrans seraient vides et la video ne
   montrerait rien du site.

     node _dev/visite-video.js              toutes les videos
     node _dev/visite-video.js 3            un seul chapitre
   ============================================================ */

const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SITE = 'http://localhost:3000';
const SORTIE = 'E:/VyRixcoli/_dev/captures/videos';

/* ---------- Quel appareil filme-t-on ? ----------

     node _dev/visite-video.js               tout, format telephone
     node _dev/visite-video.js --pc          tout, format ordinateur
     node _dev/visite-video.js 3             un chapitre, telephone
     node _dev/visite-video.js --pc 3        un chapitre, ordinateur

   Une option explicite plutot qu'un second argument : PowerShell
   supprime les arguments vides, ce qui decalait silencieusement la
   lecture et faisait passer « pc » pour un numero de chapitre. La
   visite sortait alors au format telephone, sans le dire.

   Les deux formats ne montrent pas le meme site : sous 1100 px le
   menu se replie derriere le bouton, alors qu'il s'etalle en largeur
   sur un ecran large. Une visite faite pour le telephone ne prouve
   donc rien sur l'affichage sur ordinateur. */

const args = process.argv.slice(2);
const MODE = args.includes('--pc') ? 'pc' : 'telephone';
const chapitreDemande = args.find(a => /^[1-5]$/.test(a));

const APPAREILS = {
    telephone: {
        prefixe: '',
        largeur: 390, hauteur: 844,
        echelle: 2, tactile: true,
        dossier: ''
    },
    pc: {
        prefixe: 'pc-',
        largeur: 1440, hauteur: 900,
        echelle: 1, tactile: false,
        dossier: ''
    }
};

const APP = APPAREILS[MODE];
console.log('\n  format filme : ' + MODE + '  (' + APP.largeur + ' x ' + APP.hauteur + ')');

/* Duree d'affichage de chaque écran. La premiere version laissait
   quatre secondes par page : de quoi apercevoir l'ecran, pas de quoi
   le lire. On reste sur une page assez longtemps pour que le spectateur
   comprenne, puis on defile lentement pour montrer la suite — c'est ce
   qui rend la video utile plutot que simplement longue. */
const PAUSE_HAUT = 2600;
const PAUSE_BAS = 2400;
const PAUSE = 600;

/* ---------- Légende incrustée ---------- */

const STYLE_LEGENDE = `
#vyr-legende {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483647;
    display: flex; align-items: center; gap: 10px;
    padding: 9px 14px;
    background: rgba(10, 26, 58, .93);
    color: #fff; font: 600 13px/1.3 'Segoe UI', system-ui, sans-serif;
    border-top: 2px solid #00B4D8;
}
#vyr-legende .num {
    background: #00B4D8; color: #05233A; border-radius: 999px;
    padding: 2px 8px; font-weight: 700; flex: none;
}
`;
async function legende(page, texte, numero, total) {
    await page.evaluate(({ style, texte, numero, total }) => {
        if (!document.getElementById('vyr-legende-style')) {
            const s = document.createElement('style');
            s.id = 'vyr-legende-style';
            s.textContent = style;
            document.head.appendChild(s);
        }
        let b = document.getElementById('vyr-legende');
        if (!b) {
            b = document.createElement('div');
            b.id = 'vyr-legende';
            document.body.appendChild(b);
        }
        b.innerHTML = '';
        const n = document.createElement('span');
        n.className = 'num';
        n.textContent = numero + '/' + total;
        const t = document.createElement('span');
        t.textContent = texte;
        b.appendChild(n);
        b.appendChild(t);
    }, { style: STYLE_LEGENDE, texte, numero, total });
}

/* ---------- Outils de navigation ---------- */

async function aller(page, url, texte, numero, total) {
    await page.goto(SITE + url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.waitForTimeout(600);
    await legende(page, texte, numero, total);

    /* On laisse d'abord lire le haut de l'ecran, avant tout mouvement :
       defiler d'emblee ferait perdre le titre. */
    await page.waitForTimeout(PAUSE_HAUT);

    /* Une page plus haute que l'ecran montre autre chose en dessous ;
       on defile lentement, on s'y arrete, puis on remonte. */
    const hauteur = await page.evaluate(() => document.documentElement.scrollHeight);
    const visible = await page.evaluate(() => window.innerHeight);

    if (hauteur > visible + 80) {
        await defiler(page, Math.min(hauteur - visible, 1100), 1400);
        await page.waitForTimeout(PAUSE_BAS);
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
        await page.waitForTimeout(1000);
    }
}

/* Defilement lent : la video montre le mouvement, pas un saut. */
async function defiler(page, vers, delai = 1100) {
    await page.evaluate(y => window.scrollTo({ top: y, behavior: 'smooth' }), vers);
    await page.waitForTimeout(delai);
}

/* ---------- Données réelles ---------- */

async function creerDonnees(page) {
    return await page.evaluate(async () => {
        const S = 'video' + Date.now();
        const emailClient = S + '.client@vif.sn';
        const emailTrans = S + '.trans@vif.sn';
        const mdp = 'motdepasse123';

        const client = await fetch('/api/inscription', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'client', nom: 'Awa Diouf', email: emailClient, motDePasse: mdp, pays: 'SN' })
        }).then(r => r.json());

        const trans = await fetch('/api/inscription', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'transitaire', nom: 'Mamadou Sow', email: emailTrans, motDePasse: mdp, societe: 'Sow Transit SARL', paysCouverts: ['SN'] })
        }).then(r => r.json());

        return { clientId: client.utilisateur.id, transId: trans.utilisateur.id, emailClient, emailTrans };
    });
}

async function connecter(page, email) {
    await page.evaluate(async e => {
        await fetch('/api/deconnexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        await fetch('/api/connexion', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: e, motDePasse: 'motdepasse123' })
        });
    }, email);
}

/* ---------- Scenarios ---------- */

const CHAPITRES = [
    {
        nom: '1-pages-publiques',
        titre: 'Pages publiques',
        connexion: null,
        etapes: [
            ['/ ', "Accueil : présentation du service"],
            ['/pages/simulateur.html', "Simulateur : estimer ses droits de douane"],
            ['/pages/suivi.html', "Suivi d'un colis sur la carte du monde"],
            ['/pages/guide.html', "Guide : les étapes, expliquées"],
            ['/pages/a-propos.html', "À propos"],
            ['/pages/contact.html', "Contact : téléphone et WhatsApp"],
            ['/pages/mentions-legales.html', "Mentions légales"],
            ['/pages/confidentialite.html', "Confidentialité des données"]
        ]
    },
    {
        nom: '2-inscription',
        titre: 'Inscription et connexion',
        connexion: null,
        etapes: [
            ['/pages/connexion.html', "Connexion et inscription, sur la même page"],
            ['/pages/compte.html', "Page protégée : la redirection protège le contenu"]
        ]
    },
    {
        nom: '3-espace-client',
        titre: 'Espace client',
        connexion: 'client',
        etapes: [
            ['/pages/mes-dossiers.html', "Mes dossiers"],
            ['/pages/nouveau-dossier.html', "Créer un dossier d'expédition"],
            ['/pages/transitaires-disponibles.html', "Choisir son transitaire"],
            ['/pages/suivi-demande.html', "Suivre l'avancement de la demande"]
        ]
    },
    {
        nom: '4-messagerie',
        titre: 'Messagerie client',
        connexion: 'client',
        etapes: [
            ['/pages/messagerie.html', "Messagerie : la liste des conversations"],
            ['/pages/notifications.html', "Notifications"],
            ['/pages/favoris.html', "Favoris"]
        ]
    },
    {
        nom: '5-espace-transitaire',
        titre: 'Espace transitaire',
        connexion: 'transitaire',
        etapes: [
            ['/pages/tableau-de-bord.html', "Tableau de bord"],
            ['/pages/dossiers-recus.html', "Demandes reçues : accepter ou refuser"],
            ['/pages/profil-transitaire.html', "Profil du transitaire"],
            ['/pages/abonnement.html', "Abonnement"]
        ]
    }
];

/* ---------- Boucle ---------- */

(async () => {
    const seulement = chapitreDemande ? parseInt(chapitreDemande, 10) : null;

    /* Le serveur doit tourner : sans lui, on filme des pages vides. */
    try {
        const r = await fetch(SITE + '/', { method: 'HEAD' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
    } catch (e) {
        console.log('\n  LE SERVEUR NE REPOND PAS (' + e.message + ')');
        console.log('  Lancez-le d\'abord : cd serveur puis node server.js\n');
        process.exit(1);
    }

    fs.mkdirSync(SORTIE, { recursive: true });

    const nav = await chromium.launch({
        executablePath: EDGE,
        args: ['--headless=new', '--disable-gpu', '--hide-scrollbars']
    });

    /* Un contexte de travail, sans video : il sert a creer les comptes. */
    const prep = await nav.newContext({ viewport: { width: APP.largeur, height: APP.hauteur } });
    const pagePrep = await prep.newPage();
    await pagePrep.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });
    const comptes = await creerDonnees(pagePrep);

    /* Un dossier discute, pour que la messagerie ait de quoi montrer. */
    const dossierId = await pagePrep.evaluate(async c => {
        await fetch('/api/deconnexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: c.emailClient, motDePasse: 'motdepasse123' }) });
        const d = await fetch('/api/dossiers', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ colis: { type: 'standard', valeur: 450000, paysDestination: 'SN' }, coordonnees: { nom: 'Awa', ville: 'Dakar' } }) }).then(r => r.json());
        await fetch('/api/dossiers/' + d.dossier.id + '/demandes', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transitaireId: c.transId }) });
        return d.dossier.id;
    }, comptes);

    await pagePrep.evaluate(async c => {
        await fetch('/api/deconnexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: c.emailTrans, motDePasse: 'motdepasse123' }) });
        const dem = await fetch('/api/dossiers/' + c.dossier + '/demandes', { credentials: 'same-origin' }).then(r => r.json());
        await fetch('/api/demandes/' + dem.demandes[0].id + '/reponse', { method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accepter: true }) });
        await fetch('/api/dossiers/' + c.dossier + '/messages', { method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ texte: 'Bonjour, vos documents sont-ils complets de notre côté ?' }) });
    }, { ...comptes, dossier: dossierId });

    await pagePrep.evaluate(async c => {
        await fetch('/api/deconnexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        await fetch('/api/connexion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: c.emailClient, motDePasse: 'motdepasse123' }) });
        await fetch('/api/dossiers/' + c.dossier + '/messages', { method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ texte: 'Oui, la facture est jointe. Mon colis part quand ?' }) });
    }, { ...comptes, dossier: dossierId });

    await prep.close();
    console.log('\n  comptes et dossier de demonstration crees\n');

    const produits = [];

    for (const chapitre of CHAPITRES) {
        if (seulement && chapitre.nom.split('-')[0] !== String(seulement)) continue;

        const dossierVideo = path.join(SORTIE, APP.prefixe + chapitre.nom);
        fs.rmSync(dossierVideo, { recursive: true, force: true });
        fs.mkdirSync(dossierVideo, { recursive: true });

        const ctx = await nav.newContext({
            viewport: { width: APP.largeur, height: APP.hauteur },
            deviceScaleFactor: APP.echelle,
            isMobile: APP.tactile,
            hasTouch: APP.tactile,
            locale: 'fr-FR',
            recordVideo: { dir: dossierVideo, size: { width: APP.largeur, height: APP.hauteur } }
        });
        const page = await ctx.newPage();

        if (chapitre.connexion) {
            await page.goto(SITE + '/pages/connexion.html', { waitUntil: 'domcontentloaded' });
            await connecter(page, chapitre.connexion === 'client' ? comptes.emailClient : comptes.emailTrans);
        }

        console.log('  ' + chapitre.titre);
        let n = 0;
        for (const [url, texte] of chapitre.etapes) {
            n++;
            await aller(page, url, texte, n, chapitre.etapes.length);
            console.log('    ' + n + '/' + chapitre.etapes.length + '  ' + texte);
            await page.waitForTimeout(PAUSE);
        }

        /* Sur les pages longues, un coup de defilement montre la suite
           plutot que de laisser l'image immobile. */
        if (chapitre.nom === '1-pages-publiques') {
            await page.goto(SITE + '/', { waitUntil: 'networkidle' });
            await legende(page, "Accueil : au-delà de la première image", 1, chapitre.etapes.length);
            await defiler(page, 900);
            await defiler(page, 1800);
        }

        await ctx.close();

        const fichiers = fs.readdirSync(dossierVideo).filter(f => f.endsWith('.webm'));
        if (fichiers.length) {
            const nomFinal = APP.prefixe + chapitre.nom + '.webm';
            fs.renameSync(path.join(dossierVideo, fichiers[0]), path.join(SORTIE, nomFinal));
            const ko = Math.round(fs.statSync(path.join(SORTIE, nomFinal)).size / 1024);
            produits.push({ nom: nomFinal, ko });
            console.log('    -> ' + nomFinal + '  (' + ko + ' Ko)');
        }
        fs.rmSync(dossierVideo, { recursive: true, force: true });
    }

    await nav.close();

    console.log('\n=== VIDEOS PRODUITES ===\n');
    let total = 0;
    for (const p of produits) {
        console.log('  ' + p.nom.padEnd(26) + String(p.ko).padStart(5) + ' Ko');
        total += p.ko;
    }
    console.log('\n  ' + produits.length + ' videos, ' + Math.round(total / 1024) + ' Mo au total');
    console.log('  dossier : _dev/captures/videos/');
})();
