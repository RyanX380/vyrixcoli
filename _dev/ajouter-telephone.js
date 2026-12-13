/* Ajoute le numero de telephone : page Contact + pied de page partout.

   Le numero est affiche tel quel (+229 01 29 49 83 29) mais le lien
   porte la forme compacte, sans espaces : c'est ce qu'attend un
   telephone pour lancer l'appel. Sur mobile, un simple appui ouvre
   le carnet d'appels — ce qui est le seul usage possible sur un
   telephone sans application de messagerie.

   L'insertion dans le pied de page se fait en sortant de la premiere
   balise <p> qui suit le bloc .footer-about : on ne cherche pas une
   phrase entiere, dont les accents varieraient d'une page a l'autre.
   On verifie ensuite, page par page, que le numero est bien pose une
   fois et une seule. */

const fs = require('node:fs');
const path = require('node:path');

const RACINE = 'E:/VyRixcoli';

const AFFICHE = '+229 01 29 49 83 29';
const COMPACT = '+2290129498329';

const pages = [path.join(RACINE, 'index.html')];
for (const f of fs.readdirSync(path.join(RACINE, 'pages'))) {
    if (/\.html$/.test(f)) pages.push(path.join(RACINE, 'pages', f));
}

/* ---------- 1. Le pied de page ---------- */

const BALISE_PIED =
    '<a class="footer-tel" href="tel:' + COMPACT + '">' +
    '<span class="footer-tel-icone" aria-hidden="true">☎</span>' +
    '<span>' + AFFICHE + '</span>' +
    '</a>';

let piedFait = 0, piedDeja = 0;
const problemes = [];

for (const fichier of pages) {
    const nom = path.basename(fichier);
    let s = fs.readFileSync(fichier, 'utf8');

    if (s.indexOf('footer-tel') >= 0) { piedDeja++; continue; }

    const depart = s.indexOf('<div class="footer-about">');
    if (depart < 0) { problemes.push(nom + ' : bloc footer-about introuvable'); continue; }

    const nbBlocs = s.split('<div class="footer-about">').length - 1;
    if (nbBlocs !== 1) { problemes.push(nom + ' : ' + nbBlocs + ' blocs footer-about au lieu de 1'); continue; }

    /* La premiere balise </p> apres le bloc : c'est la description. */
    const finP = s.indexOf('</p>', depart);
    if (finP < 0) { problemes.push(nom + ' : aucune description a suivre du logo'); continue; }

    const insertion = finP + 4;
    const apres = s.slice(insertion, insertion + 1);
    s = s.slice(0, insertion) + '\n                    ' + BALISE_PIED + apres + s.slice(insertion + apres.length);

    /* On compte la classe exacte : 'footer-tel' apparait aussi dans
       'footer-tel-icone', et un compte trop eleve ferait passer une
       double insertion pour une simple. */
    if (s.split('class="footer-tel"').length - 1 !== 1) { problemes.push(nom + ' : insertion incorrecte'); continue; }

    fs.writeFileSync(fichier, s, 'utf8');
    piedFait++;
}

console.log('\n  pied de page : ' + piedFait + ' pages modifiees, ' + piedDeja + ' deja a jour');

/* ---------- 2. La page Contact ---------- */

const contact = path.join(RACINE, 'pages', 'contact.html');
let c = fs.readFileSync(contact, 'utf8');

if (c.indexOf('contact-direct') >= 0) {
    console.log('  page Contact : deja a jour');
} else {
    const ANCRE = '                <div class="form-card">';
    const p = c.indexOf(ANCRE);
    if (p < 0) {
        problemes.push('contact.html : carte de formulaire introuvable');
    } else {
        const BLOC =
            '                <div class="contact-direct">\n' +
            '                    <p class="contact-direct-titre">Vous préférezJoindre par téléphone ?</p>\n' +
            '                    <a class="contact-direct-numero" href="tel:' + COMPACT + '">' + AFFICHE + '</a>\n' +
            '                    <p class="contact-direct-note">Numéro de l\'éditeur, joignable en direct.</p>\n' +
            '                </div>\n\n';

        c = c.slice(0, p) + BLOC + c.slice(p);
        fs.writeFileSync(contact, c, 'utf8');
        console.log('  page Contact : bloc ajoute');
    }
}

if (problemes.length) {
    console.log('\n  PROBLEMES :');
    problemes.forEach(x => console.log('    ' + x));
    process.exit(1);
}

/* ---------- 3. Controle final ---------- */
let sansPied = 0, sansContact = 0, doublons = 0;
for (const f of pages) {
    const s = fs.readFileSync(f, 'utf8');
    const n = s.split('class="footer-tel"').length - 1;
    if (n === 0) { sansPied++; console.log('    sans numero : ' + path.basename(f)); }
    if (n > 1) { doublons++; console.log('    ' + n + ' fois le numero : ' + path.basename(f)); }
}
if (fs.readFileSync(contact, 'utf8').indexOf('contact-direct') < 0) sansContact++;

console.log('\n  controle final :');
console.log('    ' + sansPied + ' page(s) sans numero au pied de page');
console.log('    ' + doublons + ' page(s) en double');
console.log('    ' + sansContact + ' page Contact sans bloc direct');
console.log('    occurrences du numero affiche : ' +
    (function () {
        let n = 0;
        for (const f of pages) n += (fs.readFileSync(f, 'utf8').match(new RegExp(AFFICHE.replace(/[+ ]/g, '.'), 'g')) || []).length;
        return n;
    })());
