/* Remplace le caractere telephone par une icone en SVG.

   Le glyphe depend de la police : Sora et Inter ne le dessinent pas
   forcement, et le navigateur bascule alors sur une police systeme,
   avec un rendu irregulier d'un systeme a l'autre. Un SVG trace
   directement est identique partout. */

const fs = require('node:fs');
const path = require('node:path');

const RACINE = 'E:/VyRixcoli';

/* Repris du jeu d'icones du site : stroked, 24 unites, meme epaisseur. */
const ICONE =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>' +
    '</svg>';

const ANCIEN_PIED = '<span class="footer-tel-icone" aria-hidden="true">☎</span>';
const ANCIEN_CONTACT = '<p class="contact-direct-titre">Vous préférezJoindre par téléphone ?</p>';

const NOUVEAU_CONTACT =
    '<p class="contact-direct-titre">Vous préférez joindre par téléphone ?</p>';

const pages = [path.join(RACINE, 'index.html')];
for (const f of fs.readdirSync(path.join(RACINE, 'pages'))) {
    if (/\.html$/.test(f)) pages.push(path.join(RACINE, 'pages', f));
}

let pied = 0;
for (const f of pages) {
    let s = fs.readFileSync(f, 'utf8');
    if (s.indexOf(ANCIEN_PIED) < 0) continue;
    if (s.indexOf(ANCIEN_PIED) !== s.lastIndexOf(ANCIEN_PIED)) {
        console.log('  ' + path.basename(f) + ' : occurrence multiple, page laissee de cote');
        continue;
    }
    fs.writeFileSync(f, s.replace(ANCIEN_PIED, ICONE), 'utf8');
    pied++;
}
console.log('\n  icone SVG : ' + pied + ' pieds de page mis a jour');

/* Et la correction de texte sur la page Contact. */
const contact = path.join(RACINE, 'pages', 'contact.html');
let c = fs.readFileSync(contact, 'utf8');
if (c.indexOf(ANCIEN_CONTACT) >= 0) {
    c = c.replace(ANCIEN_CONTACT, NOUVEAU_CONTACT);
    fs.writeFileSync(contact, c, 'utf8');
    console.log('  texte du titre de contact corrige (« preferezJoindre » manquait d\'une espace)');
}
