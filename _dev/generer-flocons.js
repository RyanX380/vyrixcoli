'use strict';

/* Génère les décorations SVG de l'édition Noël.
   Les flocons sont de vrais cristaux à six branches (six axes
   rotationnels), pas des points ronds : six fichiers distincts
   sont produits pour que la neige ne paraisse pas répétitive. */

const fs = require('node:fs');
const path = require('node:path');

const dossier = path.resolve(__dirname, '..', 'images', 'saisons');
fs.mkdirSync(dossier, { recursive: true });

const variantes = [
    { nom: 1, branches: [[26, 11], [18, 9]], pointe: 'losange', hex: true },
    { nom: 2, branches: [[28, 13], [20, 11], [12, 7]], pointe: 'circle', hex: false },
    { nom: 3, branches: [[24, 14], [14, 8]], pointe: 'double', hex: true },
    { nom: 4, branches: [[30, 10], [22, 12], [14, 8]], pointe: 'losange', hex: false },
    { nom: 5, branches: [[27, 12], [19, 10], [11, 6]], pointe: 'rien', hex: true },
    { nom: 6, branches: [[25, 9], [17, 11], [9, 5]], pointe: 'circle', hex: false }
];

function flocon(v) {
    const c = 40;
    let bras = '';
    for (let i = 0; i < 6; i++) {
        const a = i * 60;
        let b = `<g transform="rotate(${a} ${c} ${c})">`;
        b += `<line x1="${c}" y1="${c}" x2="${c}" y2="7"/>`;
        for (const [y, len] of v.branches) {
            b += `<line x1="${c}" y1="${y}" x2="${c - len}" y2="${y - len}"/>`;
            b += `<line x1="${c}" y1="${y}" x2="${c + len}" y2="${y - len}"/>`;
        }
        if (v.pointe === 'losange') {
            b += `<path d="M${c} 4 L${c + 4} 9 L${c} 14 L${c - 4} 9 Z"/>`;
        } else if (v.pointe === 'circle') {
            b += `<circle cx="${c}" cy="8" r="3"/>`;
        } else if (v.pointe === 'double') {
            b += `<line x1="${c - 5}" y1="10" x2="${c + 5}" y2="10"/>`;
        }
        b += '</g>';
        bras += b;
    }

    let hex = '';
    if (v.hex) {
        const pts = [];
        for (let i = 0; i < 6; i++) {
            const a = (i * 60 - 90) * Math.PI / 180;
            pts.push(`${(c + 18 * Math.cos(a)).toFixed(1)},${(c + 18 * Math.sin(a)).toFixed(1)}`);
        }
        hex = `<polygon points="${pts.join(' ')}" fill="none" stroke-opacity=".55"/>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" role="img" aria-label="Flocon de neige">
    <g fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".92">
        ${hex}
        ${bras}
        <circle cx="${c}" cy="${c}" r="3" fill="#FFFFFF" stroke="none"/>
    </g>
</svg>`;
}

for (const v of variantes) {
    fs.writeFileSync(path.join(dossier, `flocon-${v.nom}.svg`), flocon(v), 'utf8');
    console.log('flocon généré :', `flocon-${v.nom}.svg`);
}

/* Guirlande de sapin pour la barre de navigation (édition Noël). */
function guirlande() {
    const largeur = 1200;
    let branches = '';
    for (let x = 16; x < largeur; x += 22) {
        const y = 20 + 10 * Math.sin(x / 120);
        branches += `<g transform="translate(${x} ${y.toFixed(1)}) rotate(${x % 44 === 0 ? -22 : 22})" stroke="#2F6B4F" stroke-width="1.6" stroke-linecap="round">
            <line x1="0" y1="0" x2="0" y2="-17"/>
            <line x1="0" y1="-4" x2="-7" y2="-12"/>
            <line x1="0" y1="-8" x2="7" y2="-16"/>
            <line x1="0" y1="-12" x2="-5" y2="-20"/>
            <line x1="0" y1="-14" x2="5" y2="-22"/>
        </g>`;
    }
    let lumieres = '';
    for (let x = 38; x < largeur; x += 66) {
        const y = 26 + 10 * Math.sin(x / 120);
        lumieres += `<circle cx="${x}" cy="${(y + 6).toFixed(1)}" r="9" fill="#FFD98A" opacity=".18"/>
            <circle cx="${x}" cy="${(y + 6).toFixed(1)}" r="3.4" fill="#FFE7A8"/>
            <circle cx="${x}" cy="${(y + 5).toFixed(1)}" r="1.2" fill="#FFFFFF"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largeur} 80" preserveAspectRatio="none" role="img" aria-label="Guirlande de Noël">
    <path d="M0 22 Q300 48 600 22 T1200 22" fill="none" stroke="#244E3C" stroke-width="2"/>
    ${branches}
    ${lumieres}
</svg>`;
}

fs.writeFileSync(path.join(dossier, 'guirlande.svg'), guirlande(), 'utf8');
console.log('guirlande générée');

/* Bas du hero de Noël : sapins en silhouette + congère neigeuse.
   Posé en ::after du hero, derrière le texte (z-index 1). */
function decorNoel() {
    let sapins = '';
    const arbres = [
        [40, 105], [130, 78], [205, 128], [285, 92], [360, 142],
        [840, 86], [920, 132], [1000, 96], [1080, 150], [1160, 80]
    ];
    for (const [x, h] of arbres) {
        const base = 150;
        const y = base - h;
        sapins += `<path d="M${x} ${y} L${x - h * .36} ${base} L${x + h * .36} ${base} Z" fill="#0A2840" opacity=".92"/>`;
        sapins += `<path d="M${x} ${y + h * .28} L${x - h * .43} ${base} L${x + h * .43} ${base} Z" fill="#0B3150" opacity=".85"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 180" preserveAspectRatio="none" role="img" aria-label="Sapins et neige">
    <defs>
        <linearGradient id="neige" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#F4FAFF" stop-opacity=".92"/>
            <stop offset="100%" stop-color="#CFE3F5" stop-opacity=".96"/>
        </linearGradient>
    </defs>
    ${sapins}
    <path d="M0 138 Q160 112 320 132 T640 124 T960 138 T1200 120 L1200 180 L0 180 Z" fill="url(#neige)"/>
    <path d="M0 150 Q200 132 400 148 T800 142 T1200 152 L1200 180 L0 180 Z" fill="#FFFFFF" opacity=".55"/>
</svg>`;
}

fs.writeFileSync(path.join(dossier, 'noel-decor.svg'), decorNoel(), 'utf8');
console.log('décor Noël généré');
