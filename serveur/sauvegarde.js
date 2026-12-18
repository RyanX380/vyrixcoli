/* ============================================================
   VyRixcoli - sauvegarde.js
   ------------------------------------------------------------
   Copie CHIFFRÉE de la base SQLite du volume.

   - VACUUM INTO produit une copie cohérente même si la base est
     ouverte (pas besoin d'arrêter le site).
   - Le fichier est chiffré en AES-256-GCM : sans le secret, il est
     illisible.
   - Rotation : seules les N dernières sauvegardes sont gardées.

   Variables d'environnement :
   - SECRET_SAUVEGARDE     secret de chiffrement (16 caractères min.)
   - VYR_SAUVEGARDES       dossier de destination
                          (défaut : serveur/donnees/sauvegardes)
   - VYR_SAUVEGARDES_MAX   nombre de sauvegardes gardées (défaut : 7)

   Format d'un fichier : « VYR1 » + IV(12) + tag(16) + données.

   Restauration :
       node -e "require('./sauvegarde').restaurer('fichier.db.enc', 'restaure.db')"
   puis remplacer la base par restaure.db (site arrêté).
   ============================================================ */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { db } = require('./db');

const DOSSIER = process.env.VYR_SAUVEGARDES || path.join(__dirname, 'donnees', 'sauvegardes');
const MAX = Math.max(1, Number(process.env.VYR_SAUVEGARDES_MAX) || 7);
const EN_TETE = Buffer.from('VYR1');

function cle() {
    const secret = process.env.SECRET_SAUVEGARDE || '';
    if (secret.length < 16) return null;
    return crypto.scryptSync(secret, 'vyrixcoli-sauvegarde', 32);
}

function lister() {
    if (!fs.existsSync(DOSSIER)) return [];
    return fs.readdirSync(DOSSIER)
        .filter(f => /^vyrixcoli-.*\.db\.enc$/.test(f))
        .sort()
        .reverse()
        .map(f => {
            const complet = path.join(DOSSIER, f);
            return { nom: f, taille: fs.statSync(complet).size };
        });
}

function creer() {
    const k = cle();
    if (!k) {
        throw new Error('SECRET_SAUVEGARDE manquant (16 caractères minimum) : ' +
            'la sauvegarde chiffrée est impossible.');
    }
    fs.mkdirSync(DOSSIER, { recursive: true });

    const horodatage = new Date().toISOString().replace(/[:.]/g, '-');
    const copieBrute = path.join(DOSSIER, 'tmp-' + horodatage + '.db');
    if (fs.existsSync(copieBrute)) fs.unlinkSync(copieBrute);

    /* Copie cohérente de la base, sans arrêter le serveur. */
    db.exec("VACUUM INTO '" + copieBrute.replace(/'/g, "''") + "'");

    try {
        const clair = fs.readFileSync(copieBrute);
        const iv = crypto.randomBytes(12);
        const chiffreur = crypto.createCipheriv('aes-256-gcm', k, iv);
        const chiffre = Buffer.concat([chiffreur.update(clair), chiffreur.final()]);
        const tag = chiffreur.getAuthTag();

        const fichier = path.join(DOSSIER, 'vyrixcoli-' + horodatage + '.db.enc');
        fs.writeFileSync(fichier, Buffer.concat([EN_TETE, iv, tag, chiffre]));
    } finally {
        if (fs.existsSync(copieBrute)) fs.unlinkSync(copieBrute);
    }

    /* Rotation : on ne garde que les dernières. */
    const sauvegardes = fs.readdirSync(DOSSIER)
        .filter(f => /^vyrixcoli-.*\.db\.enc$/.test(f))
        .sort();
    while (sauvegardes.length > MAX) {
        fs.unlinkSync(path.join(DOSSIER, sauvegardes.shift()));
    }

    const liste = lister();
    return { nom: liste[0].nom, taille: liste[0].taille, gardees: liste.length };
}

/* Déchiffre une sauvegarde vers un fichier (base restaurée). */
function restaurer(fichier, destination) {
    const k = cle();
    if (!k) throw new Error('SECRET_SAUVEGARDE manquant.');
    if (!destination) throw new Error('Destination requise.');

    const brut = fs.readFileSync(fichier);
    if (brut.length < 32 || !brut.slice(0, 4).equals(EN_TETE)) {
        throw new Error('Fichier de sauvegarde inconnu.');
    }
    const iv = brut.slice(4, 16);
    const tag = brut.slice(16, 32);
    const donnees = brut.slice(32);

    const dechiffreur = crypto.createDecipheriv('aes-256-gcm', k, iv);
    dechiffreur.setAuthTag(tag);
    const clair = Buffer.concat([dechiffreur.update(donnees), dechiffreur.final()]);
    fs.writeFileSync(destination, clair);
    return destination;
}

module.exports = { creer, restaurer, lister, DOSSIER };
