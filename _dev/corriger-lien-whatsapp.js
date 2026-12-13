/* Corrige le lien WhatsApp : le « + » n'y a pas sa place.

   Un lien telephone s'ecrit tel:+2290129498329 — le « + » y est
   correct, et meme utile. WhatsApp, lui, n'accepte que les chiffres :
   wa.me/+2290129498329 ne ouvre pas la conversation. C'est la
   difference entre les deux liens, et elle s'oublie vite.

   On remplace partout, puis on verifie qu'il ne reste aucun « + »
   dans un lien wa.me. */

const fs = require('node:fs');
const path = require('node:path');

const RACINE = 'E:/VyRixcoli';

const MAUVAIS = 'https://wa.me/+2290129498329';
const BON = 'https://wa.me/2290129498329';

const pages = [path.join(RACINE, 'index.html')];
for (const f of fs.readdirSync(path.join(RACINE, 'pages'))) {
    if (/\.html$/.test(f)) pages.push(path.join(RACINE, 'pages', f));
}

/* Toutes les occurrences sont corrigees : une page peut legitimement
   en avoir deux — le pied de page et le bloc de contact. */
let corriges = 0;
for (const fichier of pages) {
    const s = fs.readFileSync(fichier, 'utf8');
    const n = s.split(MAUVAIS).length - 1;
    if (n === 0) continue;

    fs.writeFileSync(fichier, s.split(MAUVAIS).join(BON), 'utf8');
    corriges += n;
}
console.log('\n  ' + corriges + ' liens corriges');

/* Controle final : plus aucun lien WhatsApp mal forme sur tout le site. */
let restants = 0, corrects = 0, telsIntacts = 0;
for (const f of pages) {
    const s = fs.readFileSync(f, 'utf8');
    restants += (s.match(/wa\.me\/[^"']*[^0-9"][^"']*/g) || []).length;
    corrects += (s.split('https://wa.me/2290129498329').length - 1);
    /* Le lien telephone, lui, garde son « + ». */
    if (s.indexOf('tel:+2290129498329') >= 0) telsIntacts++;
}

console.log('  liens WhatsApp mal formes restants : ' + restants);
console.log('  liens WhatsApp corrects            : ' + corrects + ' (24 attendus : 23 pieds de page + le bloc de contact)');
console.log('  pages dont le lien tel: a garde son + : ' + telsIntacts + ' sur ' + pages.length);

if (restants > 0 || corrects !== 24 || telsIntacts !== pages.length) process.exit(1);
console.log('  tout est coherent');
