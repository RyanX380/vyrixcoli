/* ============================================================
   VyRixcoli - saisons.js (serveur)
   ------------------------------------------------------------
   Réglage de l'édition saisonnière affichée sur tout le site.

   Valeurs possibles :
     auto        la date du jour décide (défaut)
     noel | nouvel-an | ramadan | paques   forcée
     aucune      rien du tout

   Le front (js/saisons.js) applique le thème et le décor ; le
   serveur ne fait que stocker le choix et le transmettre à chaque
   page.
   ============================================================ */

'use strict';

const { un, executer } = require('./db');

const VALEURS = ['auto', 'noel', 'nouvel-an', 'ramadan', 'paques', 'aucune'];
const LIBELLES = {
    auto: 'Automatique (selon la date)',
    noel: 'Noël',
    'nouvel-an': 'Nouvel An',
    ramadan: 'Ramadan & Aïd',
    paques: 'Pâques',
    aucune: 'Aucune'
};

function choix() {
    const ligne = un("SELECT valeur FROM reglages WHERE cle = 'saison'");
    const v = ligne ? ligne.valeur : '';
    return VALEURS.indexOf(v) !== -1 ? v : 'auto';
}

function enregistrer(valeur) {
    if (VALEURS.indexOf(valeur) === -1) return false;
    executer(
        `INSERT INTO reglages (cle, valeur) VALUES ('saison', ?)
         ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur,
                                       maj_le = datetime('now')`,
        valeur
    );
    return true;
}

/* Ce que les pages reçoivent : le choix brut, et la saison forcée
   éventuelle (le front calcule la suite). */
function info() {
    const v = choix();
    return {
        choix: v,
        forcee: v === 'auto' || v === 'aucune' ? null : v,
        desactivee: v === 'aucune'
    };
}

module.exports = { VALEURS, LIBELLES, choix, enregistrer, info };
