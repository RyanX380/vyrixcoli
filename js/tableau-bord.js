/* ============================================================
   VyRixcoli — tableau-bord.js
   Tableau de bord transitaire.
   ============================================================ */

(function () {


    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || u.role !== 'transitaire') return;

        const ab = Api.statutAbonnement(u.id);
        const dossiers = Api.listerDossiers('transitaire', u.id);
        const nouveaux = dossiers.filter(d => ['envoye', 'recu'].includes(d.statut)).length;
        const enCours = dossiers.filter(d => ['verification', 'accepte', 'dedouanement', 'livraison'].includes(d.statut)).length;
        const termines = dossiers.filter(d => d.statut === 'livre').length;
        const convs = Api.listerConversations(u.id, 'transitaire');
        const nonLus = convs.reduce((acc, c) => acc + (c.nonLus || 0), 0);

        let html = '';

        // Alerte abonnement : l'essai en cours et le compte suspendu
        // n'appellent pas le même message.
        if (ab.statut === 'essai') {
            const reste = ab.joursRestants || 0;
            const rappel = reste <= (CONFIG.RAPPEL_AVANT_ECHEANCE_JOURS || 7);
            const pluriel = reste > 1 ? 's' : '';
            html += '<div class="alerte ' + (rappel ? 'alerte-warning' : 'alerte-info') + '"><span>'
                + (rappel
                    ? '<strong>Plus que ' + reste + ' jour' + pluriel + '</strong> pour souscrire votre abonnement.'
                    : 'Accès complet gratuit pendant encore ' + reste + ' jour' + pluriel + '.')
                + ' Passé ce délai votre compte sera suspendu et vous ne recevrez plus de nouveaux dossiers. '
                + '<a href="' + VYR.prefixe() + 'abonnement.html" style="color:inherit; text-decoration:underline;">Souscrire maintenant</a></span></div>';
        } else if (!Api.abonnementEnRegle(ab)) {
            const retard = ab.joursRetard ? ' depuis ' + ab.joursRetard + ' jour' + (ab.joursRetard > 1 ? 's' : '') : '';
            html += '<div class="alerte alerte-danger"><span>Votre compte est <strong>' + Api.libelleStatutAbonnement(ab.statut) + '</strong>'
                + retard + '. Vous ne recevez plus de nouveaux dossiers. '
                + '<a href="' + VYR.prefixe() + 'abonnement.html" style="color:inherit; text-decoration:underline;">Réactiver mon compte</a></span></div>';
        }

        // Chiffres clés
        html += '<div class="chiffres-grid">' +
            '<div class="chiffre-card"><div class="chiffre-valeur">' + nouveaux + '</div><div class="chiffre-label">Nouveaux dossiers</div></div>' +
            '<div class="chiffre-card"><div class="chiffre-valeur">' + enCours + '</div><div class="chiffre-label">En cours</div></div>' +
            '<div class="chiffre-card"><div class="chiffre-valeur">' + termines + '</div><div class="chiffre-label">Terminés</div></div>' +
            '<div class="chiffre-card"><div class="chiffre-valeur">' + (u.noteMoyenne || '—') + ' ★</div><div class="chiffre-label">Note moyenne (' + (u.nombreAvis || 0) + ' avis)</div></div>' +
            '<div class="chiffre-card"><div class="chiffre-valeur">' + nonLus + '</div><div class="chiffre-label">Messages non lus</div></div>' +
        '</div>';

        // Export des dossiers (CSV lisible dans Excel)
        html += '<div style="display:flex; justify-content:flex-end; margin-bottom:var(--espace-md);">' +
            '<button type="button" class="btn btn-secondary" id="btn-export-csv" style="color:var(--lien); border-color:var(--lien);">Exporter mes dossiers (CSV)</button>' +
        '</div>';

        // Derniers dossiers
        html += '<h2 style="font-size:1.25rem; margin-bottom:var(--espace-md);">Derniers dossiers</h2>';
        const derniers = dossiers.slice().sort((a, b) => b.creeLe.localeCompare(a.creeLe)).slice(0, 5);
        if (derniers.length === 0) {
            html += '<div class="vide"><p>Aucun dossier reçu pour le moment.</p></div>';
        } else {
            html += '<div style="display:flex; flex-direction:column; gap:var(--espace-sm);">';
            derniers.forEach(d => {
                const statut = CONFIG.STATUTS_DOSSIER.find(s => s.id === d.statut) || { libelle: d.statut };
                const classe = CONFIG.STATUT_CLASSE[d.statut] || 'brouillon';
                html += '<a href="' + VYR.prefixe() + 'dossiers-recus.html?id=' + d.id + '" style="display:flex; justify-content:space-between; align-items:center; gap:var(--espace-md); background:var(--surface); border:1px solid var(--bordure); border-radius:var(--rayon-md); padding:var(--espace-md); text-decoration:none; color:inherit; transition:box-shadow var(--transition-fast);" onmouseover="this.style.boxShadow=\'var(--ombre-douce)\'" onmouseout="this.style.boxShadow=\'none\'">' +
                    '<div><strong style="color:var(--titre);">' + d.numero + '</strong> <span style="font-size:.8rem; color:var(--gris-clair);">' + d.colis.paysDestination + '</span></div>' +
                    '<span class="badge ' + classe + '">' + statut.libelle + '</span>' +
                '</a>';
            });
            html += '</div>';
        }

        document.getElementById('contenu').innerHTML = html;

        /* Export CSV des dossiers du transitaire. Séparateur « ; » et
           BOM UTF-8 : c'est ce qu'Excel attend en français pour les
           accents. */
        const btnExport = document.getElementById('btn-export-csv');
        if (btnExport) {
            btnExport.addEventListener('click', function () {
                const colonnes = ['Numéro', 'Statut', 'Type', 'Description',
                    'Origine', 'Destination', 'Mode', 'Date de création',
                    'Livraison estimée'];
                const echapper = (v) => '"' + String(v === null || v === undefined ? '' : v)
                    .replace(/"/g, '""') + '"';

                const lignes = dossiers.map(d => {
                    const colis = d.colis || {};
                    const statut = (CONFIG.STATUTS_DOSSIER.find(s => s.id === d.statut)
                        || { libelle: d.statut }).libelle;
                    return [
                        d.numero, statut, colis.type || '', colis.description || '',
                        colis.paysOrigine || '', colis.paysDestination || '',
                        colis.modeTransport || '', (d.creeLe || '').slice(0, 10),
                        d.datePrevueFin || ''
                    ].map(echapper).join(';');
                });

                const csv = '\uFEFF' + [colonnes.map(echapper).join(';')]
                    .concat(lignes).join('\r\n');
                const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
                const lien = document.createElement('a');
                lien.href = url;
                lien.download = 'vyrixcoli-dossiers-' + new Date().toISOString().slice(0, 10) + '.csv';
                document.body.appendChild(lien);
                lien.click();
                lien.remove();
                setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
            });
        }
    });
})();
