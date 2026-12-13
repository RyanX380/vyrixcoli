/* Nettoyage STRICT des comptes créés pendant le scan du jour.
   Les dossiers orphelins antérieurs au scan ne sont pas touchés. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('../db');

const PATTERNS = [
    "email LIKE 'scan-%@test.local'",
    "email LIKE 'xss%@t.local'",
    "email LIKE 'pay-%@t.local'",
    "email LIKE '%-scan-%@t.local'",
    "email LIKE 'xff-%@t.local'"
];
const clauses = PATTERNS.join(' OR ');

/* On récupère les ids AVANT suppression. */
const ids = db.prepare('SELECT id FROM utilisateurs WHERE ' + clauses).all().map(l => l.id);
console.log('comptes de test trouvés :', ids.length);

const r = db.prepare('DELETE FROM utilisateurs WHERE ' + clauses).run();
console.log('comptes supprimés :', r.changes);

/* Leurs dossiers de fichiers, uniquement les leurs. */
const racine = path.join(__dirname, '..', 'donnees', 'fichiers');
let supp = 0;
for (const id of ids) {
    const d = path.join(racine, 'u' + id);
    if (fs.existsSync(d)) {
        fs.rmSync(d, { recursive: true, force: true });
        supp++;
    }
}
console.log('dossiers de fichiers supprimés :', supp);
