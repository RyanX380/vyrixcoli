/* ============================================================
   VyRixcoli — suivi-demande.js
   Page de suivi de la demande avec compte à rebours.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || u.role !== 'client') return;

        const params = new URLSearchParams(window.location.search);
        const dossierId = params.get('id');
        if (!dossierId) { window.location.href = VYR.prefixe() + 'mes-dossiers.html'; return; }

        const d = Api.dossierParId(dossierId, u.id, 'client');
        if (!d) { window.location.href = VYR.prefixe() + 'mes-dossiers.html'; return; }

        const t = Api.transitaireParId(d.transitaireId);
        const demandes = Api.listerDemandes ? Api.listerDemandes(dossierId) : [];
        const demande = demandes.find(dm => dm.statut === 'en_attente');

        let intervalId = null;

        function afficher() {
            const contenu = document.getElementById('contenu-suivi');

            if (!demande) {
                // Pas de demande active
                if (d.statut === 'accepte') {
                    contenu.innerHTML = '<div class="alerte alerte-success"><span>Votre dossier a été accepté par le transitaire. <a href="' + VYR.prefixe() + 'dossier.html?id=' + d.id + '" style="color:inherit; text-decoration:underline;">Voir le dossier</a></span></div>';
                } else {
                    contenu.innerHTML = '<div class="vide"><p>Aucune demande en cours.</p><p><a href="' + VYR.prefixe() + 'transitaires-disponibles.html?dossier=' + d.id + '" class="btn btn-primary">Choisir un transitaire</a></p></div>';
                }
                return;
            }

            // Compte à rebours
            const maintenant = new Date();
            const echeance = new Date(demande.echeanceLe);
            const restant = Math.max(0, echeance - maintenant);
            const minutes = Math.floor(restant / 60000);
            const secondes = Math.floor((restant % 60000) / 1000);
            const pct = Math.max(0, Math.min(100, (restant / (CONFIG.DELAI_REPONSE_MINUTES * 60000)) * 100));

            // Statut
            let statutTexte = 'En attente de réponse';
            let statutClasse = 'transit';
            if (demande.statut === 'acceptee') { statutTexte = 'Acceptée'; statutClasse = 'livre'; }
            else if (demande.statut === 'refusee') { statutTexte = 'Refusée'; statutClasse = 'probleme'; }
            else if (demande.statut === 'expiree') { statutTexte = 'Expirée'; statutClasse = 'probleme'; }
            else if (demande.statut === 'annulee') { statutTexte = 'Annulée'; statutClasse = 'brouillon'; }

            contenu.innerHTML =
                '<div class="form-card" style="max-width:none;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:var(--espace-lg); flex-wrap:wrap; gap:var(--espace-md);">' +
                        '<div><h2 style="margin:0;">' + d.numero + '</h2>' +
                        '<p style="margin:4px 0 0; color:var(--gris-clair); font-size:.875rem;">Transitaire : <strong>' + (t ? t.societe : '—') + '</strong></p></div>' +
                        '<span class="badge ' + statutClasse + '" style="font-size:1rem; padding:.5rem 1rem;">' + statutTexte + '</span>' +
                    '</div>' +

                    // Compte à rebours
                    '<div style="margin-bottom:var(--espace-xl);">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:var(--espace-sm);">' +
                            '<span style="font-weight:600; color:var(--titre);">Temps restant</span>' +
                            '<span style="font-family:Sora,sans-serif; font-size:1.5rem; font-weight:700; color:' + (minutes < 30 ? 'var(--rouge)' : 'var(--orange)') + ';">' +
                                String(minutes).padStart(2, '0') + ':' + String(secondes).padStart(2, '0') +
                            '</span>' +
                        '</div>' +
                        '<div class="barre-progression" style="height:12px;">' +
                            '<div class="barre-progression-remplissage" style="width:' + pct + '%; background:' + (minutes < 30 ? 'var(--rouge)' : 'var(--orange)') + ';"></div>' +
                        '</div>' +
                    '</div>' +

                    // Rappel
                    '<div class="alerte alerte-warning" style="margin-bottom:var(--espace-lg);">' +
                        '<span>Vos documents ne sont <strong>pas encore partagés</strong> avec le transitaire. Ils ne seront transmis qu\'après son acceptation.</span>' +
                    '</div>' +

                    // Actions
                    '<div style="display:flex; gap:var(--espace-md); flex-wrap:wrap;">' +
                        (demande.statut === 'en_attente' ? '<button type="button" class="btn btn-secondary" id="btn-annuler-demande" style="color:var(--rouge); border-color:var(--rouge);">Annuler et choisir un autre transitaire</button>' : '') +
                        '<a href="' + VYR.prefixe() + 'dossier.html?id=' + d.id + '" class="btn btn-secondary" style="color:var(--lien); border-color:var(--lien);">Voir le dossier</a>' +
                    '</div>' +
                '</div>';

            // Bouton annuler
            const btnAnnuler = document.getElementById('btn-annuler-demande');
            if (btnAnnuler) {
                btnAnnuler.addEventListener('click', async function () {
                    if (!confirm('Annuler cette demande et choisir un autre transitaire ?')) return;
                    await Api.annulerDemande(demande.id, u.id);
                    alert('Demandée annulée. Choisissez un autre transitaire.');
                    window.location.href = VYR.prefixe() + 'transitaires-disponibles.html?dossier=' + dossierId;
                });
            }
        }

        // Mise à jour toutes les secondes
        intervalId = setInterval(function () {
            // Vérifier si la demande a changé
            const maj = Api.listerDemandes(dossierId);
            const dm = maj.find(x => x.id === demande.id);
            if (dm) {
                demande.statut = dm.statut;
                demande.repondueLe = dm.repondueLe;
                demande.motifRefus = dm.motifRefus;
            }
            afficher();
            Api.verifierExpirations();
            Auth.mettreAJourPastilles();
        }, 1000);

        // Vérifier les expirations au chargement
        Api.verifierExpirations();
        afficher();
    });
})();
