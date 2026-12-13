/* ============================================================
   VyRixcoli - creer-admin.js
   Donne (ou retire) le droit d'administration à un compte.
   Usage :
     node _dev/creer-admin.js email@exemple.com
     node _dev/creer-admin.js email@exemple.com --retirer
   ============================================================ */

'use strict';

const base = require('../serveur/db.js');

const email = String(process.argv[2] || '').trim().toLowerCase();
const retirer = process.argv.includes('--retirer');

if (!email) {
    console.error('Usage : node _dev/creer-admin.js email@exemple.com [--retirer]');
    process.exit(1);
}

const u = base.un('SELECT id, nom, email FROM utilisateurs WHERE email = ?', email);
if (!u) {
    console.error('Aucun compte avec cet e-mail : ' + email);
    process.exit(1);
}

base.executer('UPDATE utilisateurs SET est_admin = ? WHERE id = ?', retirer ? 0 : 1, u.id);
console.log((retirer ? 'Droit d\'administration retiré à ' : 'Administrateur : ') + u.email);
