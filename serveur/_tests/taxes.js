/* ============================================================
   VyRixcoli — test des prélèvements communautaires
   ------------------------------------------------------------
   Vérifie la matrice ORIGINE x DESTINATION de js/taxes.js avec
   les cas de référence de l'audit :
   - valeur en douane 180 000 FCFA, origine Chine, destination Bénin
     -> PCS 1 440 ; PC 900 ; PUA 360 ;
   - même valeur, origine Côte d'Ivoire (UEMOA agréée) -> 0.

   Lancement :  node serveur/_tests/taxes.js
   ============================================================ */

'use strict';

const path = require('node:path');
const taxes = require(path.join(__dirname, '..', '..', 'js', 'taxes.js'));

let reussis = 0, echecs = 0;
function verifier(intitule, condition, detail) {
    if (condition) { reussis++; console.log('  OK    ' + intitule); }
    else { echecs++; console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : '')); }
}

const VALEUR = 180000;

function taux(lignes, cle) {
    const l = (lignes || []).find(x => x.cle === cle);
    return l ? l.taux : 0;
}
function montant(lignes, cle) {
    return Math.round(VALEUR * taux(lignes, cle));
}

console.log('\n=== 1. CAS DE RÉFÉRENCE (Bénin) ===\n');

const chineBenin = taxes.prelevements('hors', 'BJ');
verifier('Chine -> Bénin : PCS = 1 440', montant(chineBenin, 'pcs') === 1440, String(montant(chineBenin, 'pcs')));
verifier('Chine -> Bénin : PC = 900', montant(chineBenin, 'pc') === 900, String(montant(chineBenin, 'pc')));
verifier('Chine -> Bénin : PUA = 360', montant(chineBenin, 'pua') === 360, String(montant(chineBenin, 'pua')));
verifier('Chine -> Bénin : total 1,5 %', Math.abs(taxes.total(chineBenin) - 0.015) < 1e-12);

const ciBenin = taxes.prelevements('uemoa', 'BJ');
verifier('Côte d\'Ivoire (UEMOA) -> Bénin : aucune ligne', ciBenin.length === 0, String(ciBenin.length));
verifier('Côte d\'Ivoire (UEMOA) -> Bénin : total 0', taxes.total(ciBenin) === 0);

console.log('\n=== 2. AUTRES LIGNES DE LA MATRICE (Bénin) ===\n');

const nigeriaBenin = taxes.prelevements('cedeao', 'BJ');
verifier('Nigeria (CEDEAO hors UEMOA) -> Bénin : PCS seul', Math.abs(taxes.total(nigeriaBenin) - 0.008) < 1e-12);
verifier('Nigeria -> Bénin : PC = 0', montant(nigeriaBenin, 'pc') === 0);

const afriqueBenin = taxes.prelevements('afrique', 'BJ');
verifier('Afrique hors CEDEAO -> Bénin : 1,3 %', Math.abs(taxes.total(afriqueBenin) - 0.013) < 1e-12);
verifier('Afrique hors CEDEAO -> Bénin : PUA = 0', montant(afriqueBenin, 'pua') === 0);

console.log('\n=== 3. GARDE-FOUS ===\n');

verifier('destination inconnue : aucun taux inventé', taxes.prelevements('hors', 'ZZ').length === 0);
verifier('origine inconnue : aucun taux inventé', taxes.prelevements('inconnue', 'BJ').length === 0);
verifier('Bénin classé UEMOA', taxes.groupeDestination('BJ') === 'uemoa');
verifier('Mali classé AES', taxes.groupeDestination('ML') === 'aes');
verifier('France hors UEMOA/AES', taxes.groupeDestination('FR') === 'autre');

console.log('\n=== 4. DESTINATIONS AES : TOUT EST À CONFIRMER ===\n');

const chineMali = taxes.prelevements('hors', 'ML');
verifier('Chine -> Mali : lignes présentes', chineMali.length === 3);
verifier('Chine -> Mali : chaque ligne à confirmer', chineMali.every(l => l.aConfirmer === true));
verifier('Chine -> Mali : montants du tableau (1,5 %)', Math.abs(taxes.total(chineMali) - 0.015) < 1e-12);
verifier('UEMOA -> Mali : aucun montant appliqué', taxes.prelevements('uemoa', 'ML').length === 0);
verifier('UEMOA -> Mali : avertissement PC-AES', !!taxes.avertissement('uemoa', 'ML'));
verifier('Bénin : pas d\'avertissement AES', taxes.avertissement('hors', 'BJ') === null);

console.log('\n=== BILAN ===\n  ' + reussis + ' reussis, ' + echecs + ' echec(s)');
process.exit(echecs ? 1 : 0);
