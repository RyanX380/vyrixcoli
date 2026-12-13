/* Ajoute l'icone d'ecran d'accueil iOS.

   iOS ignore un favicon SVG : sur l'ecran d'accueil du telephone, le
   site apparaitrait sans icone, ou avec celle par defaut du navigateur.
   Il faut une image PNG, d'ou apple-touch-icon.png. */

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
    const nom = path.basename(fichier);

    if (s.indexOf('apple-touch-icon') >= 0) { dejaFaites++; continue; }

    const racine = path.basename(path.dirname(fichier)) === 'pages' ? '../' : '';
    const ancre = '<link rel="icon" type="image/svg+xml" href="' + racine + 'images/favicon.svg">';

    const p = s.indexOf(ancre);
    if (p < 0) {
        problemes.push(nom + ' : balise favicon.svg introuvable, page laissee de cote');
        continue;
    }

    const balises =
        ancre + '\n' +
        '    <link rel="apple-touch-icon" href="' + racine + 'images/apple-touch-icon.png">';

    s = s.slice(0, p) + balises + s.slice(p + ancre.length);
    fs.writeFileSync(fichier, s, 'utf8');
    modifiees++;
}

console.log('\n  ' + modifiees + ' pages modifiees, ' + dejaFaites + ' deja a jour, ' + pages.length + ' au total');
if (problemes.length) {
    console.log('  PROBLEMES :');
    problemes.forEach(p => console.log('    ' + p));
    process.exit(1);
}

let sans = 0;
for (const f of pages) if (fs.readFileSync(f, 'utf8').indexOf('apple-touch-icon') < 0) sans++;
console.log('  controle final : ' + sans + ' page(s) sans icone iOS');
