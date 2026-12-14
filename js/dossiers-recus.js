/* ============================================================
   VyRixcoli — dossiers-recus.js
   Détail d'un dossier reçu (côté transitaire).
   Résumé anonyme avant acceptation, dossier complet après.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || u.role !== 'transitaire') return;

        const params = new URLSearchParams(window.location.search);
        const idDossier = params.get('id');

        if (idDossier) afficherDetail(idDossier);
        else afficherListe();

        function afficherListe() {
            const tous = Api.listerDossiers('transitaire', u.id);
            const selStatut = document.getElementById('filtre-statut');
            const selType = document.getElementById('filtre-type');

            CONFIG.STATUTS_DOSSIER.forEach(s => selStatut.insertAdjacentHTML('beforeend', '<option value="' + s.id + '">' + s.libelle + '</option>'));
            CONFIG.TYPES_COLIS.forEach(t => selType.insertAdjacentHTML('beforeend', '<option value="' + t.id + '">' + t.libelle + '</option>'));

            function rendre() {
                const fs = selStatut.value, ft = selType.value;
                const filtres = tous.filter(d => (!fs || d.statut === fs) && (!ft || d.colis.type === ft));
                const liste = document.getElementById('liste-dossiers');
                if (filtres.length === 0) {
                    liste.innerHTML = '<div class="vide"><p>Aucun dossier reçu.</p></div>';
                    return;
                }
                filtres.sort((a, b) => b.creeLe.localeCompare(a.creeLe));
                let html = '<table class="tableau"><thead><tr><th>N°</th><th>Type</th><th>Destination</th><th>Valeur</th><th>Statut</th><th>Reçu le</th><th></th></tr></thead><tbody>';
                filtres.forEach(d => {
                    const statut = CONFIG.STATUTS_DOSSIER.find(s => s.id === d.statut) || { libelle: d.statut };
                    const classe = CONFIG.STATUT_CLASSE[d.statut] || 'brouillon';
                    html += '<tr>' +
                        '<td><strong>' + d.numero + '</strong></td>' +
                        '<td>' + (CONFIG.TYPES_COLIS.find(t => t.id === d.colis.type) || {}).libelle + '</td>' +
                        '<td>' + d.colis.paysDestination + '</td>' +
                        '<td>' + Number(d.colis.valeur || 0).toLocaleString('fr-FR') + ' ' + d.colis.devise + '</td>' +
                        '<td><span class="badge ' + classe + '">' + statut.libelle + '</span></td>' +
                        '<td>' + d.creeLe.slice(0, 10) + '</td>' +
                        '<td><button type="button" class="btn btn-secondary" style="padding:.5rem .9rem; font-size:.85rem; min-height:44px; color:var(--lien); border-color:var(--lien);" data-id="' + d.id + '">Voir</button></td>' +
                    '</tr>';
                });
                html += '</tbody></table>';
                liste.innerHTML = html;
                liste.querySelectorAll('button[data-id]').forEach(b => {
                    b.addEventListener('click', function () { afficherDetail(b.getAttribute('data-id')); });
                });
            }

            selStatut.addEventListener('change', rendre);
            selType.addEventListener('change', rendre);
            rendre();
        }

        function afficherDetail(id) {
            // Utiliser la version expurgée ou complète selon l'état de la demande
            const d = Api.getDossierPourTransitaire(id, u.id);
            if (!d) { document.getElementById('liste-dossiers').innerHTML = '<div class="vide"><p>Dossier introuvable.</p></div>'; return; }

            const demandes = Api.listerDemandes(id);
            const demande = demandes.find(dm => dm.transitaireId === u.id && dm.statut === 'en_attente');
            const accepte = demande && demande.statut === 'acceptee';

            let html = '<a href="' + VYR.prefixe() + 'dossiers-recus.html" style="color:var(--lien);">← Retour</a>';

            // Vue anonyme ou complète
            if (d._expurge) {
                html += '<h2 style="margin-top:var(--espace-md);">' + d.numero + ' <span class="badge transit">Demande en attente</span></h2>' +
                    '<div class="alerte alerte-warning" style="margin-bottom:var(--espace-xl);"><span><strong>Vue anonyme.</strong> Aucune donnée d\'identité du client n\'est visible avant acceptation.</span></div>';

                html += '<div class="form-section" style="margin-bottom:var(--espace-xl);">' +
                    '<legend class="titre-section">Résumé de la demande</legend>' +
                    '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:var(--espace-md); font-size:.9rem;">' +
                        '<div><strong>Type :</strong> ' + (CONFIG.TYPES_COLIS.find(t => t.id === d.typeColis) || {}).libelle + '</div>' +
                        '<div><strong>Description :</strong> ' + d.description + '</div>' +
                        '<div><strong>Origine :</strong> ' + d.paysOrigine + ' → <strong>Destination :</strong> ' + d.paysDestination + '</div>' +
                        '<div><strong>Transport :</strong> ' + (CONFIG.MODES_TRANSPORT.find(m => m.id === d.modeTransport) || {}).libelle + '</div>' +
                        '<div><strong>Poids :</strong> ' + d.poids + ' kg</div>' +
                        '<div><strong>Valeur estimée :</strong> ' + Number(d.valeur || 0).toLocaleString('fr-FR') + ' ' + d.devise + '</div>' +
                    '</div>' +
                '</div>';

                // Compte à rebours
                if (demande) {
                    const maintenant = new Date();
                    const echeance = new Date(demande.echeanceLe);
                    const restant = Math.max(0, echeance - maintenant);
                    const min = Math.floor(restant / 60000);
                    const sec = Math.floor((restant % 60000) / 1000);
                    html += '<div style="margin-bottom:var(--espace-xl);">' +
                        '<div class="barre-progression" style="height:10px;"><div class="barre-progression-remplissage" style="width:' + Math.max(0, (restant / (CONFIG.DELAI_REPONSE_MINUTES * 60000)) * 100) + '%; background:var(--orange);"></div></div>' +
                        '<p style="font-size:.875rem; color:var(--gris-clair); margin-top:4px;">Échéance : ' + min + 'min ' + String(sec).padStart(2, '0') + 's</p>' +
                    '</div>';
                }

                // Actions
                html += '<div style="display:flex; gap:var(--espace-md); flex-wrap:wrap;">';
                if (demande && demande.statut === 'en_attente') {
                    html += '<button class="btn btn-primary" id="btn-accepter">Accepter le travail</button>';
                    html += '<button class="btn btn-secondary" id="btn-refuser" style="color:var(--rouge); border-color:var(--rouge);">Refuser</button>';
                } else if (demande && demande.statut === 'expiree') {
                    html += '<div class="alerte alerte-danger"><span>Cette demande a expiré.</span></div>';
                }
                html += '</div>';

            } else {
                // Vue complète après acceptation
                html += '<h2 style="margin-top:var(--espace-md);">' + d.numero + ' <span class="badge ' + (CONFIG.STATUT_CLASSE[d.statut] || 'brouillon') + '">' + (CONFIG.STATUTS_DOSSIER.find(s => s.id === d.statut) || {}).libelle + '</span></h2>';

                html += '<div class="form-section" style="margin-bottom:var(--espace-xl);">' +
                    '<legend class="titre-section">Client</legend>' +
                    '<p><strong>Nom :</strong> ' + (d.coordonnees?.nom || '—') + '</p>' +
                    '<p><strong>Téléphone :</strong> ' + (d.coordonnees?.telephone || '—') + '</p>' +
                    '<p><strong>Livraison :</strong> ' + (d.coordonnees?.adresse || '—') + (d.coordonnees?.ville ? ', ' + d.coordonnees.ville : '') + '</p>' +
                '</div>';

                html += '<div class="form-section" style="margin-bottom:var(--espace-xl);">' +
                    '<legend class="titre-section">Documents (' + (d.documents?.length || 0) + ')</legend>' +
                    '<div class="documents-liste">' +
                        (d.documents || []).map(doc =>
                            '<div class="document-item"><div class="document-icone"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:20px; height:20px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div><div class="document-info"><div class="document-nom">' + doc.nom + '</div><div class="document-meta">' + (doc.format || '').toUpperCase() + '</div></div></div>'
                        ).join('') +
                    '</div>' +
                '</div>';
            }

            document.getElementById('liste-dossiers').innerHTML = html;
            document.getElementById('filtres').style.display = 'none';

            // Actions
            const btnAccepter = document.getElementById('btn-accepter');
            if (btnAccepter) {
                btnAccepter.addEventListener('click', async function () {
                    if (!confirm('Accepter ce dossier ? Vous aurez accès aux informations complètes du client.')) return;
                    const res = await Api.accepterDemande(demande.id, u.id);
                if (res.erreur) { alert(res.erreur); return; }
                    alert('Dossier accepté ! Vous avez accès aux informations du client.');
                    location.reload();
                });
            }
            const btnRefuser = document.getElementById('btn-refuser');
            if (btnRefuser) {
                btnRefuser.addEventListener('click', async function () {
                    const motif = prompt('Motif du refus (optionnel) :');
                    if (motif === null) return;
                    await Api.refuserDemande(demande.id, u.id, motif);
                    alert('Demande refusée.');
                    location.reload();
                });
            }
        }
    });
})();
