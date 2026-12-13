/* Ajoute un lien WhatsApp a cote du telephone.

   Le lien WhatsApp s'ouvre dans un onglet separe : sur telephone, il
   doit lancer l'application de messagerie, pas remplacer la page par
   un site web. C'est aussi pourquoi il porte target="_blank" avec
   rel="noopener noreferrer" — sans quoi la page ouverte pourrait
   piloter la fenetre d'origine.

   Chaque lien a sa propre icone : le telephone en trait, WhatsApp en
   marque pleine dans son vert. Les deux restent reconnaissables sans
   avoir a lire le texte.

   L'ancre du telephone est reprise telle quelle, pour ne toucher que
   ce qui doit l'etre. */

const fs = require('node:fs');
const path = require('node:path');

const RACINE = 'E:/VyRixcoli';

const AFFICHE = '+229 01 29 49 83 29';
const TEL_LIEN = '+2290129498329';
const WA_LIEN = 'https://wa.me/' + TEL_LIEN;

const ETIQUETTE = "aria-label=\"Écrire sur WhatsApp au " + AFFICHE + "\"";

/* WhatsApp : la marque officielle, en plein, contrairement aux icones
   du site qui sont en trait. */
const ICONE_WA =
    '<svg viewBox="0 0 24 24" fill="#25D366" aria-hidden="true">' +
    '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884a9.82 9.82 0 0 1 6.988 2.896 9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>' +
    '</svg>';

const pages = [path.join(RACINE, 'index.html')];
for (const f of fs.readdirSync(path.join(RACINE, 'pages'))) {
    if (/\.html$/.test(f)) pages.push(path.join(RACINE, 'pages', f));
}

const problemes = [];

/* ---------- 1. Pied de page ---------- */

/* On retrouve la balise telephone par son href, quelle que soit sa
   mise en forme, puis on l'ouvre dans un conteneur. */
const RE_TEL = /<a class="footer-tel" href="tel:\+2290129498329">[\s\S]*?<\/a>/g;

let piedFait = 0;

for (const fichier of pages) {
    const nom = path.basename(fichier);
    let s = fs.readFileSync(fichier, 'utf8');

    if (s.indexOf('footer-whatsapp') >= 0) continue;

    /* String.split sur une source de regex la chercherait litteralement,
       « [\\s\\S]*? » n'etant jamais present dans le fichier : il faut
       compter avec le moteur de regex lui-meme. */
    const tous = [...s.matchAll(RE_TEL)];
    if (tous.length !== 1) { problemes.push(nom + ' : ' + tous.length + ' lien(s) telephone dans le pied de page au lieu de 1'); continue; }

    const trouve = tous[0];

    const wa =
        '\n                    <a class="footer-whatsapp" href="' + WA_LIEN + '" ' +
        'target="_blank" rel="noopener noreferrer" ' + ETIQUETTE + '>' +
        ICONE_WA + '<span>WhatsApp</span></a>';

    const remplacement =
        '<div class="footer-contact">' + trouve[0] + wa + '\n                </div>';

    s = s.replace(RE_TEL, remplacement);
    /* Contrôles sur la page modifiée. */
    if (s.split('class="footer-contact"').length - 1 !== 1) { problemes.push(nom + ' : conteneur pose ' + s.split('class="footer-contact"').length - 1 + ' fois'); continue; }
    if (s.split('class="footer-whatsapp"').length - 1 !== 1) { problemes.push(nom + ' : lien WhatsApp incorrect'); continue; }
    if (s.split('class="footer-tel"').length - 1 !== 1) { problemes.push(nom + ' : lien telephone perdu'); continue; }

    fs.writeFileSync(fichier, s, 'utf8');
    piedFait++;
}

console.log('\n  pied de page : ' + piedFait + ' pages modifiees sur ' + pages.length);

/* ---------- 2. Page Contact ---------- */

const contact = path.join(RACINE, 'pages', 'contact.html');
let c = fs.readFileSync(contact, 'utf8');

if (c.indexOf('contact-direct-whatsapp') >= 0) {
    console.log('  page Contact : deja a jour');
} else {
    const ANCIEN =
        '<a class="contact-direct-numero" href="tel:' + TEL_LIEN + '">' + AFFICHE + '</a>';

    const nouveau =
        '<div class="contact-direct-actions">\n' +
        '                    <a class="contact-direct-numero" href="tel:' + TEL_LIEN + '">' + AFFICHE + '</a>\n' +
        '                    <a class="contact-direct-whatsapp" href="' + WA_LIEN + '" ' +
        'target="_blank" rel="noopener noreferrer" ' + ETIQUETTE + '>' + ICONE_WA + '<span>WhatsApp</span></a>\n' +
        '                </div>';

    if (c.indexOf(ANCIEN) < 0) {
        problemes.push('contact.html : lien telephone introuvable');
    } else {
        c = c.replace(ANCIEN, nouveau);
        /* L'icone du telephone, absente de la page Contact. */
        c = c.replace(
            '<a class="contact-direct-numero" href="tel:' + TEL_LIEN + '">',
            '<a class="contact-direct-numero" href="tel:' + TEL_LIEN + '">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>' +
            '</svg>');
        c = c.replace('Vous préférez joindre par téléphone ?', 'Vous préférez nous joindre directement ?');

        fs.writeFileSync(contact, c, 'utf8');
        console.log('  page Contact : lien WhatsApp et icones ajoutes');
    }
}

if (problemes.length) {
    console.log('\n  PROBLEMES :');
    problemes.forEach(x => console.log('    ' + x));
    process.exit(1);
}

/* ---------- 3. Controle final ---------- */
let sansWa = 0, sansTel = 0;
for (const f of pages) {
    const s = fs.readFileSync(f, 'utf8');
    if (s.indexOf('class="footer-whatsapp"') < 0) { sansWa++; console.log('    sans WhatsApp : ' + path.basename(f)); }
    if (s.indexOf('class="footer-tel"') < 0) { sansTel++; console.log('    sans tel : ' + path.basename(f)); }
}
const cc = fs.readFileSync(contact, 'utf8');
console.log('\n  controle final :');
console.log('    ' + sansWa + ' page(s) sans lien WhatsApp au pied de page');
console.log('    ' + sansTel + ' page(s) sans lien telephone');
console.log('    page Contact WhatsApp : ' + (cc.indexOf('contact-direct-whatsapp') >= 0 ? 'oui' : 'NON'));
