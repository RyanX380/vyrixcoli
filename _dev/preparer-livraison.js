'use strict';

/* Prépare un dossier propre à déposer sur GitHub / Render.
   Copie uniquement ce dont le serveur a besoin au démarrage, sans
   node_modules, captures, base de données locale ni archives dev. */

const fs = require('node:fs');
const path = require('node:path');

const racine = path.resolve(__dirname, '..');
const destination = path.join(racine, '_livraison');
fs.rmSync(destination, { recursive: true, force: true });
fs.mkdirSync(destination, { recursive: true });

const aCopier = [
    'index.html', 'README.md', '.gitignore', 'netlify.toml.example',
    'css', 'js', 'images', 'pages', 'vendor', 'serveur', '_dev', 'dist'
];

function filtre(src) {
    const rel = path.relative(racine, src).replace(/\\/g, '/');
    if (rel.startsWith('_livraison/')) return false;
    if (rel.includes('/node_modules/') || rel.endsWith('/node_modules')) return false;
    if (rel.includes('/captures/') || rel.endsWith('/captures')) return false;
    if (rel.startsWith('_sauvegarde/')) return false;
    if (rel.startsWith('assets/')) return false;
    if (rel.includes('/donnees/fichiers')) return false;
    if (/\.db(-wal|-shm)?$/.test(rel)) return false;
    if (rel.endsWith('sortie-verif.txt')) return false;
    return true;
}

for (const nom of aCopier) {
    const src = path.join(racine, nom);
    if (!fs.existsSync(src)) {
        console.log('absent (ignoré) :', nom);
        continue;
    }
    fs.cpSync(src, path.join(destination, nom), { recursive: true, filter: filtre });
    console.log('copié :', nom);
}

function taille(d) {
    return fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => {
        const p = path.join(d, e.name);
        return n + (e.isDirectory() ? taille(p) : fs.statSync(p).size);
    }, 0);
}

console.log('dossier prêt :', destination);
console.log('taille :', (taille(destination) / 1024 / 1024).toFixed(2), 'Mo');
