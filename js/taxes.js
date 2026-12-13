/* ============================================================
   VyRixcoli - taxes.js
   Prélèvements communautaires à l'importation : PCS, PC, PUA, PC-AES.

   RÈGLE : ils dépendent de l'ORIGINE de la marchandise (pays de
   fabrication, pas pays d'expédition) ET de la DESTINATION (pays où
   la déclaration est faite).

   Taux de référence :
   - PCS (UEMOA) 0,8 % ; PC (CEDEAO) 0,5 % ; PUA (Union africaine) 0,2 %.
   - PC-AES 0,5 % : depuis 2025, le Mali, le Burkina Faso et le Niger
     ont quitté la CEDEAO. Aucun texte douanier ne confirme encore ce
     taux : il n'est donc jamais additionné automatiquement.

   Ne sont PAS calculés ici : le droit de douane (dépend du code SH,
   dans le TEC), la TVA et les redevances nationales.
   ============================================================ */

(function (racine) {
    'use strict';

    var TAUX = {
        pcs: 0.008,   /* Prélèvement Communautaire de Solidarité (UEMOA) */
        pc: 0.005,    /* Prélèvement Communautaire (CEDEAO) */
        pua: 0.002,   /* Prélèvement de l'Union africaine */
        pcAes: 0.005  /* Prélèvement Communautaire de l'AES - À CONFIRMER */
    };

    var LIBELLES = {
        pcs: 'Prélèvement Communautaire de Solidarité (PCS)',
        pc: 'Prélèvement Communautaire (PC)',
        pua: 'Prélèvement de l\'Union africaine (PUA)',
        pcAes: 'Prélèvement Communautaire AES (PC-AES)'
    };

    /* Destinations UEMOA : Bénin, Côte d'Ivoire, Sénégal, Togo,
       Guinée-Bissau. Destinations AES : Mali, Burkina Faso, Niger. */
    var DEST_UEMOA = ['BJ', 'CI', 'SN', 'TG', 'GW'];
    var DEST_AES = ['ML', 'BF', 'NE'];
    var ORIGINES = ['uemoa', 'cedeao', 'afrique', 'hors'];

    function groupeDestination(code) {
        code = String(code || '').toUpperCase();
        if (DEST_AES.indexOf(code) !== -1) return 'aes';
        if (DEST_UEMOA.indexOf(code) !== -1) return 'uemoa';
        return 'autre';
    }

    /* Renvoie les prélèvements applicables, sous la forme
       [{ cle, taux, libelle, aConfirmer }]. La valeur en douane
       n'est pas multipliée ici : les taux sont renvoyés tels quels. */
    function prelevements(origine, destination) {
        var groupe = groupeDestination(destination);
        var lignes = [];

        function ajouter(cle) {
            lignes.push({
                cle: cle,
                taux: TAUX[cle],
                libelle: LIBELLES[cle],
                aConfirmer: false
            });
        }

        if (ORIGINES.indexOf(origine) === -1) return lignes;

        if (groupe === 'aes') {
            /* Colonne AES du tableau de l'audit. Les montants sont
               repris tels quels, et TOUT y est marqué « à confirmer » :
               un PC-AES de 0,5 % peut s'y ajouter, mais il n'est pas
               additionné tant qu'il n'est pas documenté. */
            if (origine === 'cedeao') ajouter('pcs');
            else if (origine === 'afrique') { ajouter('pcs'); ajouter('pc'); }
            else if (origine === 'hors') { ajouter('pcs'); ajouter('pc'); ajouter('pua'); }
            return lignes.map(function (l) {
                l.aConfirmer = true;
                return l;
            });
        }

        if (groupe === 'uemoa') {
            if (origine === 'cedeao') ajouter('pcs');
            else if (origine === 'afrique') { ajouter('pcs'); ajouter('pc'); }
            else if (origine === 'hors') { ajouter('pcs'); ajouter('pc'); ajouter('pua'); }
            return lignes;
        }

        /* Destination hors UEMOA / AES : on n'invente aucun taux. */
        return lignes;
    }

    function total(lignes) {
        return (lignes || []).reduce(function (somme, l) { return somme + l.taux; }, 0);
    }

    /* Message à afficher à côté d'une estimation AES, quand un taux
       n'est pas confirmé. Renvoie null pour les destinations UEMOA. */
    function avertissement(origine, destination) {
        if (groupeDestination(destination) !== 'aes') return null;
        if (origine === 'uemoa') {
            return 'Un PC-AES de 0,5 % peut s\'appliquer : à confirmer par un texte douanier.';
        }
        if (origine === 'cedeao') {
            return 'Un PC-AES de 0,5 % peut s\'ajouter au PCS : à confirmer par un texte douanier.';
        }
        return 'Montants à confirmer par un texte douanier du pays de destination.';
    }

    var api = {
        TAUX: TAUX,
        LIBELLES: LIBELLES,
        groupeDestination: groupeDestination,
        prelevements: prelevements,
        total: total,
        avertissement: avertissement
    };

    racine.VYR_TAXES = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
