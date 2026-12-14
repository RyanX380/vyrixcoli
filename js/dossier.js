/* ============================================================
   VyRixcoli — dossier.js
   Page détail d'un dossier (client + transitaire).
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u) return;

        const params = new URLSearchParams(window.location.search);
        const id = params.get('id');
        if (!id) { document.getElementById('contenu-dossier').innerHTML = '<div class="vide"><p>Dossier non spécifié.</p></div>'; return; }

        // Pour le transitaire : version expurgée ou complète
        const d = u.role === 'transitaire'
            ? Api.getDossierPourTransitaire(id, u.id)
            : Api.dossierParId(id, u.id, u.role);

        if (!d) { document.getElementById('contenu-dossier').innerHTML = '<div class="vide"><p>Dossier introuvable ou non autorisé.</p></div>'; return; }

        const isClient = u.role === 'client';
        const t = Api.transitaireParId(d.transitaireId);
        const type = CONFIG.TYPES_COLIS.find(x => x.id === d.colis?.type);
        const statut = CONFIG.STATUTS_DOSSIER.find(s => s.id === d.statut) || { libelle: d.statut };
        const classe = CONFIG.STATUT_CLASSE[d.statut] || 'brouillon';
        const peutNoter = isClient && d.statut === 'livre' && !d.avis;

        // Vérifier si le transitaire peut voir les documents
        const voirDocuments = isClient || (u.role === 'transitaire' && d.statut !== 'envoye');

        let html = '';

        // Alerte expurgation pour le transitaire
        if (d._expurge) {
            html += '<div class="alerte alerte-warning"><span><strong>Vue anonyme.</strong> Les informations d\'identité et les documents ne seront accessibles qu\'après acceptation de la demande.</span></div>';
        }

        // Alerte refus/expiration pour le client
        if (isClient && d.transitairesExclus && d.transitairesExclus.length > 0 && d.statut === 'envoye' && !d.demandeActiveId) {
            const exclus = d.transitairesExclus.map(tid => { const ex = Api.transitaireParId(tid); return ex ? ex.societe : ''; }).filter(Boolean);
            html += '<div class="alerte alerte-danger"><span>Le(s) transitaire(s) suivant(s) ont refusé ou n\'ont pas répondu : <strong>' + exclus.join(', ') + '</strong>. Veuillez choisir un autre transitaire.</span></div>';
        }

        // En-tête
        html += '<div style="margin-bottom:var(--espace-xl);">' +
            '<a href="javascript:history.back()" style="color:var(--lien);">← Retour</a>' +
            '<h2 style="margin-top:var(--espace-md);">' + d.numero + ' <span class="badge ' + classe + '">' + statut.libelle + '</span></h2>' +
        '</div>';

        // Frise de progression
        if (isClient) {
            const etapes = ['Informations', 'Documents', 'Transitaire', 'Réponse', 'Accepté', 'Dédouanement', 'Livré'];
            let etapeActive = 0;
            if (d.statut === 'brouillon') etapeActive = 0;
            else if (d.statut === 'envoye' && !d.demandeActiveId) etapeActive = 2;
            else if (d.demandeActiveId) etapeActive = 3;
            else if (d.statut === 'accepte' || d.statut === 'verification') etapeActive = 4;
            else if (['dedouanement', 'dedouane', 'livraison'].includes(d.statut)) etapeActive = 5;
            else if (d.statut === 'livre') etapeActive = 6;

            html += '<div class="frise" style="margin-bottom:var(--espace-xl);">' +
                etapes.map((lib, i) => {
                    const classe = i < etapeActive ? 'termine' : i === etapeActive ? 'active' : '';
                    const trait = i < etapes.length - 1 ? '<div class="frise-trait ' + (i < etapeActive ? 'termine' : '') + '"></div>' : '';
                    return '<div class="frise-etape ' + classe + '"><div class="frise-cercle">' + (i < etapeActive ? '✓' : i + 1) + '</div><span class="frise-libelle">' + lib + '</span></div>' + trait;
                }).join('') +
            '</div>';
        }

        // Informations colis
        html += '<div class="form-section" style="margin-bottom:var(--espace-lg);">' +
            '<legend class="titre-section">Colis</legend>' +
            '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:var(--espace-md); font-size:.9rem;">' +
                '<div><strong>Type :</strong> ' + (type ? type.libelle : d.colis.type) + '</div>' +
                '<div><strong>Description :</strong> ' + (d.colis.description || '—') + '</div>' +
                '<div><strong>Valeur :</strong> ' + Number(d.colis.valeur || 0).toLocaleString('fr-FR') + ' ' + d.colis.devise + ' — <strong>Poids :</strong> ' + d.colis.poids + ' kg</div>' +
                '<div><strong>Origine :</strong> ' + d.colis.paysOrigine + ' → <strong>Destination :</strong> ' + d.colis.paysDestination + '</div>' +
                '<div><strong>Transport :</strong> ' + (CONFIG.MODES_TRANSPORT.find(m => m.id === d.colis.modeTransport) || {}).libelle + '</div>' +
            '</div>' +
        '</div>';

        // Partie selon rôle
        if (isClient) {
            // Transitaire choisi
            html += '<div class="form-section" style="margin-bottom:var(--espace-lg);">' +
                '<legend class="titre-section">Transitaire</legend>' +
                (t
                    ? '<p style="margin:0 0 var(--espace-sm);"><strong>Société :</strong> ' + t.societe + '</p>' +
                      '<p style="margin:0 0 var(--espace-sm);"><strong>Note :</strong> ' + (t.noteMoyenne || '—') + ' ★ (' + (t.nombreAvis || 0) + ' avis)</p>' +
                      '<p style="margin:0;"><a href="' + VYR.prefixe() + 'profil-transitaire.html?id=' + t.id + '" class="btn btn-secondary" style="color:var(--lien); border-color:var(--lien);">Voir le profil</a></p>'
                    : '<p style="margin:0; color:var(--gris-clair);">Aucun transitaire assigné.</p>') +
            '</div>';
        } else if (voirDocuments) {
            // Informations client (visible seulement pour le transitaire après acceptation)
            html += '<div class="form-section" style="margin-bottom:var(--espace-lg);">' +
                '<legend class="titre-section">Client</legend>' +
                '<p style="margin:0 0 var(--espace-sm);"><strong>Nom :</strong> ' + (d.coordonnees?.nom || '—') + '</p>' +
                '<p style="margin:0 0 var(--espace-sm);"><strong>Téléphone :</strong> ' + (d.coordonnees?.telephone || '—') + '</p>' +
                '<p style="margin:0;"><strong>Livraison :</strong> ' + (d.coordonnees?.adresse || '—') + (d.coordonnees?.ville ? ', ' + d.coordonnees.ville : '') + '</p>' +
            '</div>';
        }

        // Documents (visibles seulement pour le client ou après acceptation)
        if (voirDocuments) {
            html += '<div class="form-section" style="margin-bottom:var(--espace-lg);">' +
                '<legend class="titre-section">Documents (' + (d.documents ? d.documents.length : 0) + ')</legend>' +
                (d.documents && d.documents.length > 0
                    ? '<div class="documents-liste">' + d.documents.map(doc =>
                        '<div class="document-item"><div class="document-icone"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:20px; height:20px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div><div class="document-info"><div class="document-nom">' + doc.nom + '</div><div class="document-meta">' + (doc.format || '').toUpperCase() + '</div></div></div>'
                    ).join('') + '</div>'
                    : '<p style="color:var(--gris-clair);">Aucun document.</p>') +
            '</div>';
        }

        // Historique
        html += '<div class="form-section" style="margin-bottom:var(--espace-lg);">' +
            '<legend class="titre-section">Historique</legend>' +
            '<div class="historique">' +
                (d.historique || []).slice().reverse().map(h =>
                    '<div class="historique-item"><div class="historique-date">' + h.date.slice(0, 16).replace('T', ' ') + '</div><div class="historique-texte">' + h.texte + '</div></div>'
                ).join('') +
            '</div>' +
        '</div>';

        // Actions
        let actions = '';
        if (isClient && t) actions += '<a href="' + VYR.prefixe() + 'messagerie.html?dossier=' + d.id + '" class="btn btn-primary">Écrire au transitaire</a>';
        /* Une fois le transitaire accepté, le trajet estimé (globe calé
           sur le chrono) est accessible directement. */
        if (isClient && t && d.datePrevueFin) actions += '<a href="' + VYR.prefixe() + 'suivi.html?dossier=' + d.id + '" class="btn btn-secondary">Voir le trajet estimé</a>';
        if (isClient && !t && d.statut === 'envoye' && !d.demandeActiveId) actions += '<a href="' + VYR.prefixe() + 'transitaires-disponibles.html?dossier=' + d.id + '" class="btn btn-primary">Choisir un transitaire</a>';
        if (isClient && d.demandeActiveId) actions += '<a href="' + VYR.prefixe() + 'suivi-demande.html?id=' + d.id + '" class="btn btn-primary">Voir la demande</a>';
        if (!isClient && d._expurge) actions += '<div class="alerte alerte-warning"><span>Acceptez la demande pour accéder au dossier complet.</span></div>';
        if (!isClient && !d._expurge && d.statut === 'accepte') actions += '<button class="btn btn-primary" data-action="dedouanement">Passer en dédouanement</button>';
        if (!isClient && d.statut === 'verification') actions += '<button class="btn btn-primary" data-action="accepter">Valider</button>';

        if (actions) {
            html += '<div style="display:flex; gap:var(--espace-md); flex-wrap:wrap; margin-bottom:var(--espace-xl);">' + actions + '</div>';
        }

        // Notation
        if (peutNoter) {
            html += '<div class="form-section" style="border-color:var(--etoile);">' +
                '<legend class="titre-section">Noter ce transitaire</legend>' +
                '<div class="etoiles etoiles-interactives" id="notation-etoiles" style="margin-bottom:var(--espace-md);"></div>' +
                '<textarea id="notation-commentaire" class="form-input" rows="3" placeholder="Commentaire (optionnel)..." style="height:auto; min-height:60px; margin-bottom:var(--espace-md);"></textarea>' +
                '<button class="btn btn-primary" id="btn-noter">Envoyer ma note</button>' +
            '</div>';
        } else if (isClient && d.avis) {
            html += '<div class="alerte alerte-success" style="margin-top:var(--espace-xl);"><span>Vous avez noté : <strong>' + d.avis.etoiles + ' ★</strong>' + (d.avis.commentaire ? ' — « ' + d.avis.commentaire + ' »' : '') + '</span></div>';
        }

        document.getElementById('contenu-dossier').innerHTML = html;

        // Actions transitaire
        document.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', async function () {
                const act = this.getAttribute('data-action');
                if (act === 'dedouanement') { await await Api.changerStatut(id, 'dedouanement', u.nom, 'Passage en dédouanement', 'transitaire'); }
                else if (act === 'accepter') { await await Api.changerStatut(id, 'verification', u.nom, 'Dossier vérifié', 'transitaire'); }
                location.reload();
            });
        });

        // Notation
        if (peutNoter) {
            let note = 0;
            const etoilesDiv = document.getElementById('notation-etoiles');
            function dessinerEtoiles() {
                etoilesDiv.innerHTML = '';
                for (let i = 1; i <= 5; i++) {
                    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                    s.setAttribute('viewBox', '0 0 24 24');
                    s.setAttribute('width', '32'); s.setAttribute('height', '32');
                    s.setAttribute('fill', i <= note ? 'currentColor' : 'none');
                    s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8');
                    s.style.cursor = 'pointer';
                    s.innerHTML = '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>';
                    s.addEventListener('click', async function () { note = i; dessinerEtoiles(); });
                    s.addEventListener('mouseenter', function () { s.style.transform = 'scale(1.2)'; });
                    s.addEventListener('mouseleave', function () { s.style.transform = 'scale(1)'; });
                    etoilesDiv.appendChild(s);
                }
            }
            dessinerEtoiles();
            document.getElementById('btn-noter').addEventListener('click', async function () {
                if (note === 0) { alert('Sélectionnez une note.'); return; }
                const res = Api.noterTransitaire(d.id, u.id, d.transitaireId, note, document.getElementById('notation-commentaire').value.trim());
                if (res.erreur) { alert(res.erreur); return; }
                alert('Merci ! Nouvelle moyenne : ' + res.moyenne + ' ★');
                location.reload();
            });
        }
    });
})();
