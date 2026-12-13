/* Insere la marque du logo dans l'en-tete et le pied de page.

   Le mot-symbole « VyRixcoli » est coupe en trois morceaux pour
   pouvoir colorer « Rix » en bleu comme dans le logo choisi. C'est du
   texte, pas une image : le logo reste lisible par un lecteur d'ecran
   et selectionnable au copier-coller.

   On ancre sur le libelle exact existant, pour ne toucher qu'aux deux
   elements vises : un remplacement approximatif casserait la mise en
   page sans qu'on le voie. */

const fs = require('node:fs');
const path = require('node:path');

const RACINE = 'E:/VyRixcoli';

const pages = [path.join(RACINE, 'index.html')];
for (const f of fs.readdirSync(path.join(RACINE, 'pages'))) {
    if (/\.html$/.test(f)) pages.push(path.join(RACINE, 'pages', f));
}

const ANCIEN_NAV = '<a href="{racine}index.html" class="logo">VyRixcoli</a>';
const ANCIEN_FOOTER = '<a href="{racine}index.html" class="footer-logo">VyRixcoli</a>';

let modifiees = 0, dejaFaites = 0;
const problemes = [];

for (const fichier of pages) {
    let s = fs.readFileSync(fichier, 'utf8');
    const nom = path.basename(fichier);

    if (s.indexOf('logo-orbite') >= 0) { dejaFaites++; continue; }

    /* index.html est a la racine, les autres dans pages/. */
    const racine = path.basename(path.dirname(fichier)) === 'pages' ? '../' : '';

    const ancienNav = ANCIEN_NAV.replace('{racine}', racine);
    const ancienFooter = ANCIEN_FOOTER.replace('{racine}', racine);

    const nbNav = s.split(ancienNav).length - 1;
    const nbFooter = s.split(ancienFooter).length - 1;

    if (nbNav !== 1) problemes.push(nom + ' : logo d en-tete trouve ' + nbNav + ' fois au lieu de 1');
    if (nbFooter !== 1) problemes.push(nom + ' : logo de pied de page trouve ' + nbFooter + ' fois au lieu de 1');
    if (nbNav !== 1 || nbFooter !== 1) continue;

    const nouveauNav = '<a href="' + racine + 'index.html" class="logo">' +
        '<img src="' + racine + 'images/logo-orbite.svg" alt="" width="30" height="30">' +
        '<span class="logo-texte">Vy<span class="logo-accent">Rix</span>coli</span>' +
        '</a>';

    const nouveauFooter = '<a href="' + racine + 'index.html" class="footer-logo">' +
        '<img src="' + racine + 'images/logo-orbite-sombre.svg" alt="" width="30" height="30">' +
        '<span class="logo-texte">Vy<span class="logo-accent">Rix</span>coli</span>' +
        '</a>';

    s = s.replace(ancienNav, nouveauNav).replace(ancienFooter, nouveauFooter);

    fs.writeFileSync(fichier, s, 'utf8');
    modifiees++;
    if (modifiees === 1) {
        console.log('  exemple en-tete :\n    ' + nouveauNav + '\n');
        console.log('  exemple pied de page :\n    ' + nouveauFooter);
    }
}

console.log('\n  ' + modifiees + ' pages modifiees, ' + dejaFaites + ' deja a jour, ' + pages.length + ' au total');

if (problemes.length) {
    console.log('\n  PROBLEMES :');
    problemes.forEach(p => console.log('    ' + p));
    process.exit(1);
}

/* Controle final : chaque page doit avoir les deux marques. */
let sansMarque = 0, sansSombre = 0;
for (const f of pages) {
    const s = fs.readFileSync(f, 'utf8');
    if (s.indexOf('images/logo-orbite.svg') < 0) { sansMarque++; console.log('    sans marque claire : ' + path.basename(f)); }
    if (s.indexOf('images/logo-orbite-sombre.svg') < 0) { sansSombre++; console.log('    sans marque sombre : ' + path.basename(f)); }
}
console.log('  controle final : ' + sansMarque + ' sans marque claire, ' + sansSombre + ' sans marque sombre');
