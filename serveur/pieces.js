/* ============================================================
   VyRixcoli - pieces.js
   Pièces exigées selon le type de marchandise.

   Source UNIQUE : data/pieces.json (non servi au public). Le front
   la lit par GET /api/pieces. Une correction se fait donc à un seul
   endroit.

   Le serveur s'en sert pour calculer les pièces manquantes d'un
   dossier ; le transitaire peut ensuite les réclamer au client.
   ============================================================ */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FICHIER = path.join(__dirname, '..', 'data', 'pieces.json');

let PIECES = {};
try {
    PIECES = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));
} catch (e) {
    console.error('[pieces] lecture impossible :', e.message);
    PIECES = {};
}

const VIDE = { documentsRequis: [], documentsOptionnels: [] };

function pourType(type) {
    const p = PIECES[String(type || '')];
    if (!p) return VIDE;
    return {
        documentsRequis: p.documentsRequis || [],
        documentsOptionnels: p.documentsOptionnels || []
    };
}

function liste() {
    return PIECES;
}

/* Pièces obligatoires encore absentes, comparées aux documents du
   dossier par leur intitulé de type (sans tenir compte de la casse). */
function manquantes(type, documents) {
    const presents = new Set(
        (documents || []).map(d => String(d.type || '').trim().toLowerCase())
    );
    return pourType(type).documentsRequis
        .filter(p => !presents.has(String(p.nom).trim().toLowerCase()));
}

module.exports = { pourType, liste, manquantes };
