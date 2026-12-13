/* ============================================================
   VyRixcoli — mes-dossiers.js
   Liste des dossiers client avec étape du parcours.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || u.role !== 'client') return;

        const dossiers = Api.listerDossiers('client', u.id);
        const liste = document.getElementById('liste-dossiers');
        const selStatut = document.getElementById('filtre-statut');

        // Remplir le filtre
        CONFIG.STATUTS_DOSSIER.forEach(s => selStatut.insertAdjacentHTML('beforeend', '<option value="' + s.id + '">' + s.libelle + '</option>'));

        // Compteurs
        const enCours = dossiers.filter(d => !['livre', 'refuse', 'annule'].includes(d.statut)).length;
        const livres = dossiers.filter(d => d.statut === 'livre').length;
        document.getElementById('compteurs').innerHTML =
            '<span><strong>' + dossiers.length + '</strong> total</span>' +
            '<span><strong>' + enCours + '</strong> en cours</span>' +
            '<span><strong>' + livres + '</strong> livré(s)</span>';

        function getEtape(d) {
            if (d.statut === 'brouillon') return { num: 1, libelle: 'Informations' };
            if (d.statut === 'envoye' && !d.demandeActiveId) return { num: 3, libelle: 'Choix transitaire' };
            if (d.demandeActiveId) return { num: 4, libelle: 'Attente réponse' };
            if (d.statut === 'accepte' || d.statut === 'verification') return { num: 5, libelle: 'Accepté' };
            if (['dedouanement', 'dedouane', 'livraison'].includes(d.statut)) return { num: 6, libelle: 'En cours' };
            if (d.statut === 'livre') return { num: 7, libelle: 'Livré' };
            if (['refuse', 'annule'].includes(d.statut)) return { num: 0, libelle: 'Terminé' };
            return { num: 2, libelle: 'Documents' };
        }

        function getAction(d) {
            const etape = getEtape(d);
            if (etape.num === 1) return { texte: 'Continuer mon dossier', href: VYR.prefixe() + 'nouveau-dossier.html?reprendre=' + d.id, classe: 'btn-primary' };
            if (etape.num === 2) return { texte: 'Ajouter les documents', href: VYR.prefixe() + 'nouveau-dossier.html?reprendre=' + d.id, classe: 'btn-primary' };
            if (etape.num === 3) return { texte: 'Choisir un transitaire', href: VYR.prefixe() + 'transitaires-disponibles.html?dossier=' + d.id, classe: 'btn-primary' };
            if (etape.num === 4) return { texte: 'Voir la demande', href: VYR.prefixe() + 'suivi-demande.html?id=' + d.id, classe: 'btn-primary' };
            if (etape.num === 5 || etape.num === 6) return { texte: 'Voir le détail', href: VYR.prefixe() + 'dossier.html?id=' + d.id, classe: 'btn-secondary' };
            if (etape.num === 7) return { texte: 'Noter le transitaire', href: VYR.prefixe() + 'dossier.html?id=' + d.id, classe: 'btn-secondary' };
            return { texte: 'Voir le détail', href: VYR.prefixe() + 'dossier.html?id=' + d.id, classe: 'btn-secondary' };
        }

        function rendre() {
            const filtre = selStatut.value;
            const filtres = dossiers.filter(d => !filtre || d.statut === filtre);
            if (filtres.length === 0) {
                liste.innerHTML = '<div class="vide"><p>Aucun dossier pour le moment.</p><p style="margin-top:var(--espace-md);"><a href="' + VYR.prefixe() + 'nouveau-dossier.html" class="btn btn-primary">Créer mon premier dossier</a></p></div>';
                return;
            }
            filtres.sort((a, b) => b.creeLe.localeCompare(a.creeLe));

            const carte = document.createElement('div');
            carte.style.display = 'flex';
            carte.style.flexDirection = 'column';
            carte.style.gap = 'var(--espace-md)';

            filtres.forEach(d => {
                const t = Api.transitaireParId(d.transitaireId);
                const type = CONFIG.TYPES_COLIS.find(x => x.id === d.colis.type);
                const statut = CONFIG.STATUTS_DOSSIER.find(s => s.id === d.statut) || { libelle: d.statut };
                const classe = CONFIG.STATUT_CLASSE[d.statut] || 'brouillon';
                const etape = getEtape(d);
                const action = getAction(d);
                const pct = Math.min(100, (etape.num / 7) * 100);

                // Alerte refus/expiration
                let alerte = '';
                if (d.transitairesExclus && d.transitairesExclus.length > 0 && d.statut === 'envoye' && !d.demandeActiveId) {
                    alerte = '<div class="alerte alerte-danger" style="margin-bottom:var(--espace-md);"><span>Votre dossier a été refusé ou n\'a pas reçu de réponse. Choisissez un autre transitaire.</span></div>';
                }

                const item = document.createElement('div');
                item.style.cssText = 'background:var(--surface); border:1px solid var(--bordure); border-radius:var(--rayon); padding:var(--espace-lg);';
                item.innerHTML =
                    alerte +
                    '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:var(--espace-lg); flex-wrap:wrap;">' +
                        '<div style="flex:1; min-width:200px;">' +
                            '<div style="display:flex; align-items:center; gap:var(--espace-sm); flex-wrap:wrap;">' +
                                '<strong style="color:var(--titre); font-family:Sora,sans-serif;">' + d.numero + '</strong>' +
                                '<span class="badge ' + classe + '">' + statut.libelle + '</span>' +
                            '</div>' +
                            '<div style="font-size:.875rem; color:var(--gris-clair); margin-top:6px;">' +
                                (type ? type.libelle : d.colis.type) + ' • ' + d.colis.paysDestination + ' • ' + Number(d.colis.valeur || 0).toLocaleString('fr-FR') + ' FCFA' +
                            '</div>' +
                            '<div style="font-size:.8rem; color:var(--gris-clair); margin-top:4px;">Transitaire : ' + (t ? t.societe : 'Non assigné') + '</div>' +
                        '</div>' +
                        '<div style="display:flex; gap:var(--espace-sm); flex-shrink:0;">' +
                            '<a href="' + action.href + '" class="btn ' + action.classe + '" style="padding:.6rem 1.2rem;">' + action.texte + '</a>' +
                        '</div>' +
                    '</div>' +
                    '<div style="margin-top:var(--espace-md);">' +
                        '<div style="display:flex; justify-content:space-between; font-size:.75rem; color:var(--gris-clair); margin-bottom:4px;">' +
                            '<span>Étape ' + etape.num + '/7</span>' +
                            '<span>' + etape.libelle + '</span>' +
                        '</div>' +
                        '<div class="barre-progression" style="height:6px;"><div class="barre-progression-remplissage" style="width:' + pct + '%;"></div></div>' +
                    '</div>';
                carte.appendChild(item);
            });

            liste.innerHTML = '';
            liste.appendChild(carte);
        }

        selStatut.addEventListener('change', rendre);
        rendre();
    });
})();
