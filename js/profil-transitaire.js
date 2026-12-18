/* ============================================================
   VyRixcoli — profil-transitaire.js
   Profil public d'un transitaire (visible des clients).
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u) return;

        const params = new URLSearchParams(window.location.search);
        const id = params.get('id');
        if (!id) { document.getElementById('contenu-profil').innerHTML = '<div class="vide"><p>Transitaire non spécifié.</p></div>'; return; }

        const t = Api.transitaireParId(id);
        if (!t) { document.getElementById('contenu-profil').innerHTML = '<div class="vide"><p>Transitaire introuvable.</p></div>'; return; }

        const avis = Api.listerAvisTransitaire(id);
        const ab = Api.statutAbonnement(id);
        const estFav = u.role === 'client' && Api.estFavori(u.id, id);

        let html = '<div class="form-card" style="max-width:none;">' +
            '<div class="transitaire-tete" style="margin-bottom:var(--espace-lg);">' +
                '<div class="transitaire-logo" style="width:72px; height:72px; font-size:1.5rem;">' + (t.societe ? t.societe.split(' ').map(m => m.charAt(0)).slice(0, 2).join('').toUpperCase() : 'TR') + '</div>' +
                '<div><h2 style="margin:0;">' + t.societe +
                    (t.statutVerification === 'verifie'
                        ? ' <span style="font-size:.7rem; font-weight:600; color:var(--vert); border:1px solid var(--vert); border-radius:var(--rayon-full); padding:.1rem .5rem; vertical-align:middle;">✓ Vérifié</span>'
                        : '') + '</h2>' +
                '<div class="transitaire-specialites">' + (t.specialites || []).join(' • ') + '</div>' +
                '<div style="margin-top:var(--espace-sm);">' + (t.noteMoyenne || '—') + ' ★ (' + (t.nombreAvis || 0) + ' avis)</div></div>' +
            '</div>' +
            '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:var(--espace-lg); margin-bottom:var(--espace-xl);">' +
                '<div><strong style="color:var(--titre);">Pays couverts</strong><p style="margin:0;">' + (t.paysCouverts || []).join(', ') + '</p></div>' +
                '<div><strong style="color:var(--titre);">Modes de transport</strong><p style="margin:0;">' + (t.modes || []).map(m => (CONFIG.MODES_TRANSPORT.find(x => x.id === m) || {}).libelle).join(', ') + '</p></div>' +
                '<div><strong style="color:var(--titre);">Types de colis</strong><p style="margin:0;">' + (t.typesColis || []).map(tc => (CONFIG.TYPES_COLIS.find(x => x.id === tc) || {}).libelle).join(', ') + '</p></div>' +
                '<div><strong style="color:var(--titre);">Délai de réponse</strong><p style="margin:0;">~' + (t.delaiReponseHeures || CONFIG.DELAI_REPONSE_HEURES) + 'h</p></div>' +
            '</div>' +
            '<div style="display:flex; gap:var(--espace-md); flex-wrap:wrap;">' +
                (u.role === 'client' ? '<button type="button" class="btn btn-primary" id="btn-choisir-profil">Choisir pour un nouveau dossier</button>' : '') +
                (u.role === 'client' ? '<button type="button" class="btn-coeur ' + (estFav ? 'favori' : '') + '" id="btn-fav-profil" style="width:44px; height:44px;"><svg viewBox="0 0 24 24" fill="' + (estFav ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></button>' : '') +
            '</div>' +
        '</div>';

        // Avis récents
        if (avis.length > 0) {
            html += '<div class="form-card" style="max-width:none;"><h3 style="font-size:1rem;">Avis récents</h3>';
            avis.slice(0, 5).forEach(a => {
                html += '<div style="padding:var(--espace-md) 0; border-bottom:1px solid var(--bordure);">' +
                    '<div style="color:var(--etoile); font-weight:600;">' + a.etoiles + ' ★</div>' +
                    (a.commentaire ? '<p style="margin:var(--espace-sm) 0 0; font-size:.9rem;">' + a.commentaire + '</p>' : '') +
                    '<div style="font-size:.75rem; color:var(--gris-clair); margin-top:4px;">' + a.creeLe.slice(0, 10) +
                        /* Un avis ne peut être laissé que sur un dossier livré
                           par ce transitaire : il est donc vérifié. */
                        ' · <span style="color:var(--vert);">✓ Avis vérifié</span></div>' +
                '</div>';
            });
            html += '</div>';
        }

        document.getElementById('contenu-profil').innerHTML = html;

        // Actions
        const btnChoisir = document.getElementById('btn-choisir-profil');
        if (btnChoisir) btnChoisir.addEventListener('click', function () { window.location.href = VYR.prefixe() + 'nouveau-dossier.html'; });
        const btnFav = document.getElementById('btn-fav-profil');
        if (btnFav) btnFav.addEventListener('click', function () {
            if (Api.estFavori(u.id, id)) { Api.retirerFavori(u.id, id); btnFav.classList.remove('favori'); btnFav.querySelector('svg').setAttribute('fill', 'none'); }
            else { Api.ajouterFavori(u.id, id); btnFav.classList.add('favori'); btnFav.querySelector('svg').setAttribute('fill', 'currentColor'); }
        });
    });
})();
