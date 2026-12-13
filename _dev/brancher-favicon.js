/* Branche l'icone du site sur toutes les pages.

   Sans elle, le navigateur demande /favicon.ico a chaque chargement
   et reçoit une 404 : une requete inutile, et aucune icône dans
   l'onglet ni sur l'écran d'accueil du téléphone.

   L'icone est posée juste avant la feuille de style principale, à la
   meme place que la declaration des polices. */

const fs = require('node:fs');
const path = require('node:path');

const RACINE = 'E:/VyRixcoli';

const pages = [path.join(RACINE, 'index.html')];
for (const f of fs.readdirSync(path.join(RACINE, 'pages'))) {
    if (/\.html$/.test(f)) pages.push(path.join(RACINE, 'pages', f));
}

let modifiees = 0, dejaFaites = 0;
const problemes = [];

for (const fichier of pages) {
    let s = fs.readFileSync(fichier, 'utf8');

    if (s.indexOf('favicon.svg') >= 0) { dejaFaites++; continue; }

    /* On se cale sur le lien vers les polices, qui existe maintenant
       sur toutes les pages : c'est notre point d'ancrage. */
    const relatif = path.basename(path.dirname(fichier)) === 'pages' ? '../css/polices.css' : 'css/polices.css';
    const ancre = '<link rel="stylesheet" href="' + relatif + '">';

    const p = s.indexOf(ancre);
    if (p < 0) {
        problemes.push(path.basename(fichier) + ' : lien polices.css introuvable, page laissee de cote');
        continue;
    }

    const icone = path.basename(path.dirname(fichier)) === 'pages' ? '../images/favicon.svg' : 'images/favicon.svg';
    const balise = '<link rel="icon" type="image/svg+xml" href="' + icone + '">';

    s = s.slice(0, p) + balise + '\n    ' + s.slice(p);

    if (s.indexOf(balise) < 0) {
        problemes.push(path.basename(fichier) + ' : insertion echouee');
        continue;
    }

    fs.writeFileSync(fichier, s, 'utf8');
    modifiees++;
}

console.log('\n  ' + modifiees + ' pages modifiees, ' + dejaFaites + ' deja a jour, ' + pages.length + ' au total');
if (problemes.length) {
    console.log('  PROBLEMES :');
    problemes.forEach(x => console.log('    ' + x));
    process.exit(1);
}

/* Controle final, sur toutes les pages. */
let sans = 0;
for (const f of pages) {
    if (fs.readFileSync(f, 'utf8').indexOf('favicon.svg') < 0) { sans++; console.log('    sans icone : ' + path.basename(f)); }
}
console.log('  controle final : ' + sans + ' page(s) sans icone');
