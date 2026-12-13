/* Recupere les polices Google et les heberge localement.

   Objectif : plus aucun appel vers un tiers. Aujourd'hui, la feuille
   de style distante bloque l'affichage de la page pendant que le
   serveur de Google repond — mesure : environ 2 secondes de trop sur
   une connexion 3G faible. En plus, l'adresse IP de chaque visiteur
   partait chez Google, sur un service qui traite des donnees de
   colis et des informations personnelles.

   On ne garde que les jeux latin et latin-ext : le francais n'a
   besoin de rien d'autre, et les autres jeux doublent le poids pour
   des caracteres que le site n'affiche jamais. */

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

const RACINE = 'E:/VyRixcoli';
const DOSSIER = path.join(RACINE, 'vendor', 'polices');
const URL_CSS = 'https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=Inter:wght@300;400;500;600&display=swap';

/* Un identifiant de navigateur recent : c'est ce qui fait que Google
   renvoie du woff2, seul format qui pese la moitie de l'ancien. */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function telecharger(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { 'User-Agent': UA } }, r => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume();
                return telecharger(r.headers.location).then(resolve, reject);
            }
            if (r.statusCode !== 200) {
                r.resume();
                return reject(new Error('HTTP ' + r.statusCode + ' pour ' + url));
            }
            const morceaux = [];
            r.on('data', c => morceaux.push(c));
            r.on('end', () => resolve(Buffer.concat(morceaux)));
        }).on('error', reject);
    });
}

/* Extrait un valeur d'une propriete CSS, ou null. */
function propriete(css, nom) {
    const m = css.match(new RegExp(nom + ':\\s*([^;]+);'));
    return m ? m[1].trim() : null;
}

(async () => {
    fs.mkdirSync(DOSSIER, { recursive: true });

    console.log('\n=== 1. FEUILLE DE STYLE GOOGLE ===\n');
    const cssGoogle = (await telecharger(URL_CSS)).toString('utf8');
    const blocs = cssGoogle.split('@font-face').slice(1);
    console.log('  ' + blocs.length + ' blocs recus');

    const utiles = [];
    for (const bloc of blocs) {
        const famille = (bloc.match(/font-family:\s*'([^']+)'/) || [])[1];
        const url = (bloc.match(/url\((https:[^)]+)\)/) || [])[1];
        const plage = propriete(bloc, 'unicode-range') || '';
        if (!famille || !url) continue;

        const etendu = /U\+0100-02BA/.test(plage);
        const latin = /U\+0000-00FF/.test(plage);
        if (!latin && !etendu) continue;

        utiles.push({
            famille: famille,
            poids: propriete(bloc, 'font-weight') || '400',
            plage: plage,
            url: url,
            etendu: etendu
        });
    }
    console.log('  ' + utiles.length + ' blocs retenus (latin + latin-etendu)');

    /* --- 2. Telechargement --- */
    console.log('\n=== 2. TELECHARGEMENT ===\n');
    const nomFichier = (u) => path.basename(new URL(u).pathname);
    const noms = new Map();
    let total = 0;

    for (const b of utiles) {
        if (noms.has(b.url)) continue;
        const nom = nomFichier(b.url);
        const contenu = await telecharger(b.url);
        fs.writeFileSync(path.join(DOSSIER, nom), contenu);
        noms.set(b.url, nom);
        total += contenu.length;
        console.log('  ' + nom.padEnd(36) + Math.round(contenu.length / 1024) + ' Ko');
    }
    console.log('\n  total : ' + Math.round(total / 1024) + ' Ko pour ' + noms.size + ' fichiers');

    /* --- 3. Feuille de style locale --- */
    console.log('\n=== 3. FEUILLE DE STYLE LOCALE ===\n');

    let sortie = `/* ============================================================
   VyRixcoli — polices hebergees
   ------------------------------------------------------------
   Ces polices etaient chargees depuis Google Fonts. Cela posait trois
   problemes concrets :

   - la feuille de style distante BLOQUAIT l'affichage de la page
     pendant que le serveur de Google repondait — mesure : environ
     2 secondes de trop sur une connexion 3G faible ;
   - Google est eloigne d'Afrique de l'Ouest : le temps de reponse
     y est mauvais, et le devient aussi des que le reseau coupe ;
   - l'adresse IP de chaque visiteur partait chez Google, sur un
     service qui traite des donnees de colis et des informations
     personnelles.

   Les fichiers sont desormais servis avec le site : meme rendu,
   aucun appel vers un tiers.

   font-display: swap — le texte s'affiche immediatement avec une
   police de remplacement, puis la vraie arrive. Le visiteur ne voit
   jamais une page vide en attendant.

   Seuls les jeux latin et latin-etendu sont conserves : le francais
   n'a besoin de rien d'autre.
   ============================================================ */

`;

    const vues = new Set();
    let declarations = 0;

    /* Sora et Inter sont des polices variables : un seul fichier couvre
       toutes les graisses. Google renvoie donc un bloc par graisse,
       tous pointant sur le meme fichier. Declarer les quatre fois ne
       coute rien, mais c'est quatre fois trop : on regroupe en une
       seule declaration couvrant toute la plage de graisses. */
    const parFichier = new Map();
    for (const b of utiles) {
        const nom = noms.get(b.url);
        const poids = parseInt(b.poids, 10) || 400;
        const clef = b.famille + '|' + nom;
        const existant = parFichier.get(clef);
        if (existant) {
            existant.min = Math.min(existant.min, poids);
            existant.max = Math.max(existant.max, poids);
        } else {
            parFichier.set(clef, {
                famille: b.famille, nom: nom,
                min: poids, max: poids, plage: b.plage, etendu: b.etendu
            });
        }
    }

    for (const f of parFichier.values()) {
        declarations++;
        const poids = (f.min === f.max) ? String(f.min) : String(f.min) + ' ' + f.max;

        sortie += '@font-face {\n';
        sortie += "    font-family: '" + f.famille + "';\n";
        sortie += '    font-style: normal;\n';
        sortie += '    font-weight: ' + poids + ';\n';
        sortie += '    font-display: swap;\n';
        sortie += "    src: url('../vendor/polices/" + f.nom + "') format('woff2');\n";
        sortie += '    unicode-range: ' + f.plage + ';\n';
        sortie += '}\n\n';
    }

    fs.writeFileSync(path.join(RACINE, 'css', 'polices.css'), sortie, 'utf8');
    console.log('  css/polices.css ecrit');
    console.log('  ' + declarations + ' declarations @font-face');
    console.log('  familles : ' + [...parFichier.values()].map(f => f.famille + ' ' + (f.min === f.max ? f.min : f.min + '-' + f.max)).join(', '));
})();
