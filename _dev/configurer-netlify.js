'use strict';

/* Génère netlify.toml à partir de l'adresse du serveur Node hébergé
   ailleurs (Render, Railway, VPS, …).

   Usage :
     VYR_API_HOST=https://mon-serveur.onrender.com node _dev/configurer-netlify.js
   ou, sur Windows :
     $env:VYR_API_HOST='https://mon-serveur.onrender.com'
     node _dev/configurer-netlify.js

   Toute requête est renvoyée vers le serveur Node : les pages HTML
   y sont injectées avec la session, et /api/* y existe réellement.
   Un proxy uniquement sur /api/* laisserait les pages statiques
   sans session, et la connexion semblerait réussir puis rebondir. */

const fs = require('node:fs');
const path = require('node:path');

const racine = path.resolve(__dirname, '..');
const brut = process.env.VYR_API_HOST || '';
const hote = brut.trim().replace(/\/+$/, '');

if (!/^https?:\/\/[^\s/]+/i.test(hote)) {
    console.error('VYR_API_HOST manquant ou invalide.');
    console.error('Exemple : https://vyrixcoli.onrender.com');
    process.exitCode = 1;
} else {
    const contenu = `# Généré par _dev/configurer-netlify.js — ne pas éditer à la main.
[build]
  publish = "dist"

# Le serveur Node sert les pages ET l'API. Netlify agit comme proxy :
# même origine pour le navigateur, cookies et session conservés.
[[redirects]]
  from = "/*"
  to = "${hote}/:splat"
  status = 200
  force = true
`;
    fs.writeFileSync(path.join(racine, 'netlify.toml'), contenu, 'utf8');
    fs.mkdirSync(path.join(racine, 'dist'), { recursive: true });
    const marqueur = path.join(racine, 'dist', '.gitkeep');
    if (!fs.existsSync(marqueur)) fs.writeFileSync(marqueur, '', 'utf8');
    console.log('netlify.toml généré pour :', hote);
    console.log('Dossier de publication : dist/ (dossier créé).');
}
