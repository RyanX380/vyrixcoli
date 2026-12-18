/* ============================================================
   VyRixcoli - regimes.js
   Liste UNIQUE des régimes douaniers.
   ------------------------------------------------------------
   Tout le site lit ce fichier : Guide, Nouveau dossier, Dossier,
   Simulateur, historique. Une correction se fait donc à un seul
   endroit.

   ⚠️ Les définitions viennent du document de référence du projet
   (lui-même issu d'une vidéo douanière) : elles doivent être
   RELUES par un transitaire ou la Douane avant publication.

   Règle : le client exprime une INTENTION (jamais un code), le
   transitaire du dossier fixe et confirme le code.
   ============================================================ */

'use strict';

const REGIMES = [
    {
        code: 'IM4',
        nom: 'Mise à la consommation',
        famille: 'importation',
        explication: 'Vous payez les droits et taxes, puis vous utilisez votre marchandise librement.',
        pourParticulier: 'Le cas courant d\'un achat en ligne.',
        exemple: 'Un achat en ligne livré au Bénin.',
        courant: true
    },
    {
        code: 'IM5',
        nom: 'Importation temporaire',
        famille: 'importation',
        explication: 'La marchandise entre pour un usage précis, puis elle repart.',
        pourParticulier: 'Rare : du matériel pour un salon ou un chantier.',
        exemple: 'Du matériel apporté pour une exposition.',
        courant: false
    },
    {
        code: 'IM6',
        nom: 'Réimportation',
        famille: 'importation',
        explication: 'Une marchandise sortie temporairement revient au pays.',
        pourParticulier: 'Un objet revenu d\'une réparation à l\'étranger.',
        exemple: 'Un téléphone réparé hors du pays.',
        courant: false
    },
    {
        code: 'IM7',
        nom: 'Entrée en entrepôt',
        famille: 'importation',
        explication: 'La marchandise est stockée sous contrôle douanier, droits suspendus.',
        pourParticulier: 'Des marchandises stockées avant de décider de leur destination.',
        exemple: 'Un conteneur placé en entrepôt au port.',
        courant: false
    },
    {
        code: 'IM8',
        nom: 'Transit',
        famille: 'importation',
        explication: 'La marchandise passe d\'un bureau de douane à un autre.',
        pourParticulier: 'Un colis qui traverse le pays vers une autre destination.',
        exemple: 'Marchandise débarquée au Bénin et réexpédiée au Niger.',
        courant: false
    },
    {
        code: 'EX1',
        nom: 'Exportation définitive',
        famille: 'exportation',
        explication: 'La marchandise quitte le pays pour ne plus y revenir.',
        pourParticulier: 'Un envoi définitif à l\'étranger.',
        exemple: 'Des marchandises vendues à un client étranger.',
        courant: false
    },
    {
        code: 'EX2',
        nom: 'Exportation temporaire',
        famille: 'exportation',
        explication: 'La marchandise sort pour un temps, avec un retour prévu.',
        pourParticulier: 'Un objet envoyé à l\'étranger pour une exposition.',
        exemple: 'Du matériel prêté pour un événement hors du pays.',
        courant: false
    },
    {
        code: 'EX3',
        nom: 'Réexportation',
        famille: 'exportation',
        explication: 'Une marchandise importée repart.',
        pourParticulier: 'Un colis renvoyé après son arrivée.',
        exemple: 'Marchandise refusée et renvoyée au vendeur.',
        courant: false
    }
];

/* Les 5 intentions proposées au client dans « Nouveau dossier ».
   Le défaut est « je la garde et l'utilise » (IM4). */
const INTENTIONS = [
    { id: 'garder', libelle: 'Je la garde et l\'utilise', regime: 'IM4' },
    { id: 'temporaire', libelle: 'Elle repart après un temps', regime: 'IM5' },
    { id: 'retour', libelle: 'Elle revient d\'un séjour à l\'étranger', regime: 'IM6' },
    { id: 'entrepot', libelle: 'Je la stocke sous douane', regime: 'IM7' },
    { id: 'traverser', libelle: 'Elle traverse le pays', regime: 'IM8' }
];

const INTENTION_DEFAUT = 'garder';

function parCode(code) {
    const c = String(code || '').toUpperCase();
    return REGIMES.find(r => r.code === c) || null;
}

function intentionParId(id) {
    return INTENTIONS.find(i => i.id === id) || null;
}

/* Code proposé par défaut au transitaire selon l'intention du client.
   Le transitaire reste seul à pouvoir le confirmer ou le changer. */
function intentionVersRegime(id) {
    const i = intentionParId(id);
    return i ? i.regime : 'IM4';
}

/* Version expédiée au navigateur : uniquement ce qui est public. */
function listePublique() {
    return REGIMES.map(r => ({
        code: r.code,
        nom: r.nom,
        famille: r.famille,
        explication: r.explication,
        pourParticulier: r.pourParticulier,
        exemple: r.exemple,
        courant: r.courant
    }));
}

module.exports = {
    REGIMES,
    INTENTIONS,
    INTENTION_DEFAUT,
    parCode,
    intentionParId,
    intentionVersRegime,
    listePublique
};
