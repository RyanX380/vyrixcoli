/* ============================================================
   VyRixcoli — transitaires-disponibles.js
   Page de choix du transitaire pour un dossier.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || u.role !== 'client') return;

        const params = new URLSearchParams(window.location.search);
        const dossierId = params.get('dossier');
        if (!dossierId) { window.location.href = VYR.prefixe() + 'mes-dossiers.html'; return; }

        const d = Api.dossierParId(dossierId, u.id, 'client');
        if (!d) { window.location.href = VYR.prefixe() + 'mes-dossiers.html'; return; }

        // Vérifier que le dossier est prêt (documents obligatoires fournis)
        const type = CONFIG.TYPES_COLIS.find(t => t.id === d.colis.type);
        if (type) {
            const manquants = type.documentsRequis.filter(doc => {
                return !(d.documents || []).some(f => f.nom === doc.nom);
            });
            if (manquants.length > 0) {
                alert('Il manque des documents obligatoires. Complétez votre dossier avant de choisir un transitaire.');
                window.location.href = VYR.prefixe() + 'nouveau-dossier.html?reprendre=' + dossierId;
                return;
            }
        }

        // Afficher les infos du dossier
        const infoDiv = document.getElementById('info-dossier');
        infoDiv.innerHTML =
            '<h3 style="font-size:1rem; margin-bottom:var(--espace-sm);">Votre dossier</h3>' +
            '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:var(--espace-md); font-size:.875rem;">' +
                '<div><strong style="color:var(--titre);">N°</strong><br>' + d.numero + '</div>' +
                '<div><strong style="color:var(--titre);">Type</strong><br>' + (type ? type.libelle : d.colis.type) + '</div>' +
                '<div><strong style="color:var(--titre);">Destination</strong><br>' + d.colis.paysDestination + '</div>' +
                '<div><strong style="color:var(--titre);">Transport</strong><br>' + (CONFIG.MODES_TRANSPORT.find(m => m.id === d.colis.modeTransport) || {}).libelle + '</div>' +
                '<div><strong style="color:var(--titre);">Valeur</strong><br>' + Number(d.colis.valeur || 0).toLocaleString('fr-FR') + ' ' + d.colis.devise + '</div>' +
            '</div>';

        // Charger les transitaires compatibles
        let favorisDabord = false;
        function charger() {
            const liste = Api.listerTransitairesCompatiblesPourDossier(dossierId);
            const conteneur = document.getElementById('liste-transitaires');
            const aucun = document.getElementById('aucun-resultat');

            if (liste.length === 0) {
                conteneur.innerHTML = '';
                aucun.style.display = 'block';
                return;
            }
            aucun.style.display = 'none';

            // Tri : favoris (si demandé), puis correspondance au dossier, puis note
            const favorisIds = Api.listerFavoris(u.id).map(t => t.id);

            /* Mise en avant : un transitaire qui couvre le port de
               destination, le mode de transport et le type de colis du
               dossier passe devant. */
            const colis = d.colis || {};
            function correspondance(t) {
                let n = 0;
                if ((t.paysCouverts || []).includes(colis.paysDestination)) n++;
                if ((t.modes || []).includes(colis.modeTransport)) n++;
                if ((t.typesColis || []).includes(colis.type)) n++;
                return n;
            }

            liste.sort((a, b) => {
                if (favorisDabord) {
                    const fa = favorisIds.includes(a.id) ? 1 : 0;
                    const fb = favorisIds.includes(b.id) ? 1 : 0;
                    if (fa !== fb) return fb - fa;
                }
                const ca = correspondance(a);
                const cb = correspondance(b);
                if (ca !== cb) return cb - ca;
                return (b.noteMoyenne || 0) - (a.noteMoyenne || 0);
            });

            conteneur.innerHTML = '';
            liste.forEach(t => {
                const estFav = favorisIds.includes(t.id);
                const card = document.createElement('div');
                card.className = 'transitaire-card';
                card.innerHTML =
                    '<div class="transitaire-tete">' +
                        '<div class="transitaire-logo">' + (t.societe ? t.societe.split(' ').map(m => m.charAt(0)).slice(0, 2).join('').toUpperCase() : 'TR') + '</div>' +
                        '<div><div class="transitaire-nom">' + t.societe + '</div>' +
                        (correspondance(t) === 3
                            ? '<span class="badge transit" style="margin-top:4px;">Correspond à votre dossier</span>'
                            : '') +
                        '<div class="transitaire-specialites">' + (t.specialites || []).join(' • ') + '</div></div>' +
                    '</div>' +
                    '<div class="transitaire-meta">' +
                        '<span>' + etoilesSVG(t.noteMoyenne) + ' <strong>' + (t.noteMoyenne || '—') + '</strong> (' + (t.nombreAvis || 0) + ' avis)</span>' +
                        '<span>Réponse ~' + (t.delaiReponseHeures || CONFIG.DELAI_REPONSE_HEURES) + 'h</span>' +
                    '</div>' +
                    '<div class="transitaire-meta">' +
                        '<span>' + (t.paysCouverts || []).join(', ') + '</span>' +
                    '</div>' +
                    '<div class="transitaire-pied">' +
                        '<button type="button" class="btn-coeur ' + (estFav ? 'favori' : '') + '" data-id="' + t.id + '" title="Favori"><svg viewBox="0 0 24 24" fill="' + (estFav ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></button>' +
                        '<a href="' + VYR.prefixe() + 'profil-transitaire.html?id=' + t.id + '" class="btn btn-secondary" style="color:var(--lien); border-color:var(--lien);">Profil</a>' +
                        '<button type="button" class="btn-choisir" data-id="' + t.id + '">Choisir ce transitaire</button>' +
                    '</div>';
                conteneur.appendChild(card);

                // Favori
                card.querySelector('.btn-coeur').addEventListener('click', function () {
                    if (Api.estFavori(u.id, t.id)) { Api.retirerFavori(u.id, t.id); this.classList.remove('favori'); this.querySelector('svg').setAttribute('fill', 'none'); }
                    else { Api.ajouterFavori(u.id, t.id); this.classList.add('favori'); this.querySelector('svg').setAttribute('fill', 'currentColor'); }
                });

                // Choisir
                card.querySelector('.btn-choisir').addEventListener('click', function () {
                    ouvrirModale(t);
                });
            });
        }

        function etoilesSVG(note) {
            let html = '<span class="etoiles">';
            for (let i = 1; i <= 5; i++) {
                const remplie = i <= Math.round(note || 0);
                html += '<svg viewBox="0 0 24 24" fill="' + (remplie ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
            }
            return html + '</span>';
        }

        // Modale de confirmation
        let transitaireChoisi = null;
        function ouvrirModale(t) {
            transitaireChoisi = t;
            document.getElementById('modale-transitaire').innerHTML =
                '<strong>' + t.societe + '</strong><br>' +
                (t.noteMoyenne || '—') + ' ★ (' + (t.nombreAvis || 0) + ' avis)<br>' +
                'Réponse ~' + (t.delaiReponseHeures || CONFIG.DELAI_REPONSE_HEURES) + 'h';
            document.getElementById('modale-confirmation').style.display = 'flex';
        }

        document.getElementById('btn-annuler-choix').addEventListener('click', function () {
            document.getElementById('modale-confirmation').style.display = 'none';
            transitaireChoisi = null;
        });

        document.getElementById('btn-confirmer-choix').addEventListener('click', async function () {
            if (!transitaireChoisi) return;
            const res = await Api.creerDemande(dossierId, transitaireChoisi.id);
                if (res.erreur) { alert(res.erreur); return; }
            document.getElementById('modale-confirmation').style.display = 'none';
            alert('Demande envoyée à ' + transitaireChoisi.societe + '. Vous serez notifié de sa réponse.');
            window.location.href = VYR.prefixe() + 'suivi-demande.html?id=' + dossierId;
        });

        // Filtres
        document.getElementById('btn-filtre-favoris').addEventListener('click', function () {
            favorisDabord = !favorisDabord;
            this.textContent = favorisDabord ? 'Trier par note' : 'Favoris d\'abord';
            charger();
        });

        document.getElementById('btn-mieux-note').addEventListener('click', function () {
            const liste = Api.listerTransitairesCompatiblesPourDossier(dossierId);
            if (liste.length === 0) return;
            liste.sort((a, b) => (b.noteMoyenne || 0) - (a.noteMoyenne || 0));
            ouvrirModale(liste[0]);
        });

        // Vérifier les expirations au chargement
        Api.verifierExpirations();

        charger();
    });
})();
