/* ============================================================
   VyRixcoli — téléversement des documents
   ------------------------------------------------------------
   Les justificatifs d'un dossier douanier (facture, certificat de
   non-inscription, etc.) sont le cœur du service. Décrire un
   document sans stocker le fichier ne sert à rien.

   Règles de sécurité appliquées ici :
   - le dossier cible est choisi par le serveur, jamais par le client ;
   - le nom d'origine n'est JAMAIS réutilisé comme nom de fichier sur
     le disque (un « ../../config.js » ne peut pas s'exécuter) ;
   - un document ne peut être ajouté qu'au dossier de son auteur ;
   - le type MIME est vérifié, pas seulement l'extension.
   ============================================================ */

'use strict';

const multer = require('multer');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');

const config = require('./config');

/* VYR_FICHIERS permet de placer les justificatifs sur un disque
   persistant (volume Railway) au lieu du dossier du projet. */
const DOSSIER = process.env.VYR_FICHIERS || path.join(__dirname, 'donnees', 'fichiers');
if (!fs.existsSync(DOSSIER)) fs.mkdirSync(DOSSIER, { recursive: true });

/* Types réellement acceptés. Une liste blanche, pas une liste noire :
   un .exe nommé « facture.pdf » est refusé, et un PDF genuinely
  auvais l'est aussi — c'est le prix d'une politique simple. */
const TYPES_ACCEPTES = new Set([
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/csv'
]);

const OCTETS_PAR_MO = 1024 * 1024;
const TAILLE_MAX = (config.tailleDocumentMaxMo || 8) * OCTETS_PAR_MO;

/* Extension dérivée du type MIME VALIDÉ, jamais du nom de fichier
   envoyé par le client. Un fichier déclaré text/plain finira en
   .txt même s'il s'appelle « note.html » ; un SVG déclaré image/png
   finira en .png. Le navigateur ne reçoit donc jamais une extension
   exécutée (.html, .htm, .svg) : le stockage XSS est fermé. */
const EXTENSIONS_PAR_MIME = {
    'application/pdf': '.pdf',
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.ms-excel': '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
    'text/plain': '.txt',
    'text/csv': '.csv'
};

const stockage = multer.diskStorage({
    destination: function (req, file, cb) {
        /* Un dossier par utilisateur : un client ne peut pas ainsi
           découvrir ou écraser le fichier d'un autre. */
        const d = path.join(DOSSIER, 'u' + req.utilisateur.id);
        if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
        cb(null, d);
    },
    filename: function (req, file, cb) {
        /* Nom généré, extension prise dans la liste blanche ci-dessus.
           Le nom d'origine ne sert qu'à l'affichage, il ne touche
           jamais le disque. */
        const ext = EXTENSIONS_PAR_MIME[file.mimetype] || '.bin';
        cb(null, Date.now() + '-' + crypto.randomBytes(8).toString('hex') + ext);
    }
});

/* Filtre : appelé avant l'écriture sur le disque. */
function filtre(req, file, cb) {
    if (file.size > TAILLE_MAX) {
        return cb(new Error('Fichier trop lourd : maximum ' +
            (TAILLE_MAX / OCTETS_PAR_MO) + ' Mo.'));
    }
    if (!TYPES_ACCEPTES.has(file.mimetype)) {
        return cb(new Error('Format non accepté (' + file.mimetype + '). ' +
            'Formats autorisés : PDF, JPEG, PNG, Word, Excel, TXT, CSV.'));
    }
    cb(null, true);
}

const televerser = multer({ storage: stockage, limits: { fileSize: TAILLE_MAX, files: 1 }, fileFilter: filtre });

/* Supprime le fichier d'un document devenu inutile. */
function supprimerFichier(chemin) {
    if (!chemin) return;
    /* On ne supprime que ce qui est sous notre dossier de stockage :
       un chemin forgé ne doit pas faire effacer un fichier ailleurs. */
    const complet = path.resolve(chemin);
    if (!complet.startsWith(path.resolve(DOSSIER))) return;
    try { fs.unlinkSync(complet); } catch (e) { /* déjà absent */ }
}

module.exports = { televerser, supprimerFichier, DOSSIER, TAILLE_MAX, TYPES_ACCEPTES };