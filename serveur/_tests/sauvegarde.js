/* ============================================================
   VyRixcoli - test des sauvegardes chiffrées
   ------------------------------------------------------------
   Vérifie la copie cohérente de la base, le chiffrement, la
   restauration, la rotation et le refus sans secret.

   Lancement :  node serveur/_tests/sauvegarde.js
   ============================================================ */

'use strict';

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const TMP = path.join(os.tmpdir(), 'vyr-test-sauvegarde-' + Date.now());
fs.mkdirSync(TMP, { recursive: true });

process.env.VYR_BDD = path.join(TMP, 'test.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';
process.env.SECRET_SAUVEGARDE = 'secret-de-sauvegarde-de-test';
process.env.VYR_SAUVEGARDES = path.join(TMP, 'sauvegardes');
process.env.VYR_SAUVEGARDES_MAX = '2';

require('../db');
const sauvegarde = require('../sauvegarde');

let reussis = 0, echecs = 0;
function verifier(intitule, condition, detail) {
    if (condition) { reussis++; console.log('  OK    ' + intitule); }
    else { echecs++; console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : '')); }
}

console.log('\n=== 1. CRÉATION ===\n');

const r1 = sauvegarde.creer();
const fichier1 = path.join(sauvegarde.DOSSIER, r1.nom);
verifier('sauvegarde créée', fs.existsSync(fichier1), fichier1);

const brut = fs.readFileSync(fichier1);
verifier('fichier chiffré (en-tête VYR1)', brut.slice(0, 4).toString() === 'VYR1');
verifier('contenu illisible en clair', brut.indexOf('SQLite format 3') < 0);
verifier('aucun fichier temporaire laissé',
    !fs.readdirSync(sauvegarde.DOSSIER).some(f => f.startsWith('tmp-')));

console.log('\n=== 2. RESTAURATION ===\n');

const dest = path.join(TMP, 'restaure.db');
sauvegarde.restaurer(fichier1, dest);
verifier('base restaurée valide',
    fs.readFileSync(dest).slice(0, 15).toString() === 'SQLite format 3');

console.log('\n=== 3. ROTATION ===\n');

sauvegarde.creer();
sauvegarde.creer();
verifier('rotation : 2 sauvegardes gardées', sauvegarde.lister().length === 2,
    String(sauvegarde.lister().length));

console.log('\n=== 4. PROTECTIONS ===\n');

process.env.SECRET_SAUVEGARDE = 'un-autre-secret-de-test';
let refuse = false;
try { sauvegarde.restaurer(fichier1, path.join(TMP, 'x.db')); } catch (e) { refuse = true; }
verifier('mauvais secret refusé', refuse);

process.env.SECRET_SAUVEGARDE = '';
refuse = false;
try { sauvegarde.creer(); } catch (e) { refuse = true; }
verifier('sans secret : création refusée', refuse);

console.log('\n=== BILAN ===\n  ' + reussis + ' reussis, ' + echecs + ' echec(s)');
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
process.exit(echecs ? 1 : 0);
