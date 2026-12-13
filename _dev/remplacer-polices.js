/* Remplace l'appel a Google Fonts par un lien vers la feuille locale.

   Trois balises disparaissent (deux preconnect et une feuille de style
   distante) et une seule les remplace. Les chemins sont relatifs a la
   page : `css/polices.css` a la racine, `../css/polices.css` dans
   pages/ — comme pour style.css.

   On verifie chaque page : un remplacement a moitie fait laisserait
   une page sans police, et le defaut ne se verrait qu'en la regardant. */

const fs = require('node:fs');
const path = require('node:path');

const RACINE = 'E:/VyRixcoli';

const ANCIENNES = [
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com">',
    '<link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">'
];

const pages = [];
pages.push(path.join(RACINE, 'index.html'));
for (const f of fs.readdirSync(path.join(RACINE, 'pages'))) {
    if (/\.html$/.test(f)) pages.push(path.join(RACINE, 'pages', f));
}

let modifiees = 0, dejaFaites = 0;
const problemes = [];

for (const fichier of pages) {
    let s = fs.readFileSync(fichier, 'utf8');
    const avant = s;

    if (s.indexOf('css/polices.css') >= 0 && s.indexOf('fonts.googleapis.com') < 0) {
        dejaFaites++;
        continue;
    }

    /* Les trois balises se suivent, eventuellement separees par des
       lignes vides ou des commentaires. */
    for (const balise of ANCIENNES) {
        if (s.indexOf(balise) < 0) {
            problemes.push(path.basename(fichier) + ' : balise absente -> ' + balise.slice(0, 55));
        }
    }

    const nb = ANCIENNES.filter(b => s.indexOf(b) >= 0).length;
    if (nb !== 3) {
        problemes.push(path.basename(fichier) + ' : ' + nb + '/3 balises trouvees, page laissee de cote');
        continue;
    }

    const relatif = path.basename(path.dirname(fichier)) === 'pages' ? '../css/polices.css' : 'css/polices.css';
    const nouvelle = '<link rel="stylesheet" href="' + relatif + '">';

    let position = -1;
    for (const balise of ANCIENNES) {
        const p = s.indexOf(balise);
        if (p >= 0 && (position < 0 || p < position)) position = p;
    }

    /* On retire les trois balises et leurs lignes vides voisines. */
    let debut = position;
    let fin = position + ANCIENNES[0].length;
    for (const balise of ANCIENNES) {
        const p = s.indexOf(balise);
        if (p < 0) continue;
        fin = Math.max(fin, p + balise.length);
    }
    const debutLigne = s.lastIndexOf('\n', debut) + 1;
    const finLigne = s.indexOf('\n', fin);
    s = s.slice(0, debutLigne) + nouvelle + '\n' + s.slice(finLigne < 0 ? s.length : finLigne);

    if (s.indexOf('fonts.googleapis.com') >= 0 || s.indexOf('fonts.gstatic.com') >= 0) {
        problemes.push(path.basename(fichier) + ' : reference Google encore presente apres remplacement');
        continue;
    }

    fs.writeFileSync(fichier, s, 'utf8');
    modifiees++;
    if (modifiees <= 2) console.log('  exemple : ' + avant.split('\n')[6].trim().substring(0, 50) + '  ->  ' + nouvelle);
}

console.log('\n  ' + modifiees + ' pages modifiees, ' + dejaFaites + ' deja a jour, ' + pages.length + ' au total');
if (problemes.length) {
    console.log('\n  PROBLEMES :');
    problemes.forEach(p => console.log('    ' + p));
    process.exit(1);
}
console.log('  aucune reference a Google ne subsiste');

let restantes = 0;
for (const f of pages) {
    restantes += (fs.readFileSync(f, 'utf8').match(/fonts\.(googleapis|gstatic)\.com/g) || []).length;
}
console.log('  controle final : ' + restantes + ' reference(s) sur ' + pages.length + ' pages');
