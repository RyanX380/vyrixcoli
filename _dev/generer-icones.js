'use strict';

/* Paquets d'icônes saisonnières.
   On récupère des SVG dessinés professionnellement (Twemoji) plutôt
   que des tracés approximatifs : aucun effet « gribouilli ». Ils sont
   enregistrés localement dans images/saisons/icones/ — le site ne
   dépend d'aucun CDN à l'exécution.

   Source : github.com/twitter/twemoji, licende CC-BY 4.0.
   Exécuter : node _dev/generer-icones.js
*/

const fs = require('node:fs');
const path = require('node:path');

const racine = path.resolve(__dirname, '..');
const dossier = path.join(racine, 'images', 'saisons', 'icones');
fs.mkdirSync(dossier, { recursive: true });

const BASE = 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/';

const paquets = {
    noel: {
        cadeau: '1f381',
        cloche: '1f514',
        sapin: '1f384',
        etoile: '2b50',
        canne: '2744'
    },
    'nouvel-an': {
        feu: '1f386',
        flute: '1f942',
        horloge: '1f570',
        confetti: '1f38a',
        etoile: '2b50'
    },
    ramadan: {
        lanterne: '1f3ee',
        croissant: '1f319',
        etoile: '2b50',
        datte: '1fad2',
        cadeau: '1f381'
    },
    paques: {
        oeuf: '1f95a',
        fleur: '1f338',
        panier: '1f9fa',
        lapin: '1f430',
        papillon: '1f98b'
    }
};

async function telecharger(saison, nom, code) {
    const reponse = await fetch(BASE + code + '.svg');
    if (!reponse.ok) throw new Error(`${saison}-${nom} : HTTP ${reponse.status}`);
    const svg = await reponse.text();
    fs.writeFileSync(path.join(dossier, `${saison}-${nom}.svg`), svg, 'utf8');
    console.log('icône :', `${saison}-${nom}.svg`, '(' + svg.length + ' octets)');
}

(async function () {
    for (const [saison, icones] of Object.entries(paquets)) {
        for (const [nom, code] of Object.entries(icones)) {
            await telecharger(saison, nom, code);
        }
    }
    console.log('total :', Object.values(paquets).reduce((n, p) => n + Object.keys(p).length, 0), 'icônes');
})().catch(e => {
    console.error('Échec du téléchargement :', e.message);
    process.exitCode = 1;
});
