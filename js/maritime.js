/* ============================================================
   VyRixcoli — maritime.js
   Espace d'une société maritime : publier et gérer ses annonces
   et ses escales. Les routes /api/maritime/* revérifient le droit
   côté serveur.
   ============================================================ */

(function () {
    'use strict';

    function echapper(v) {
        return String(v === null || v === undefined ? '' : v)
            .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function optionsPorts() {
        return '<option value="">Tous les ports</option>' +
            CONFIG.PAYS_UEMOA.map(p => '<option value="' + p.code + '">' + p.nom + '</option>').join('');
    }

    document.addEventListener('DOMContentLoaded', async function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || !u.estMaritime) return;
        const zone = document.getElementById('contenu-maritime');
        if (!zone) return;

        let societe;
        try {
            societe = await Api.maritimeMoi();
        } catch (e) {
            zone.innerHTML = '<div class="alerte alerte-danger"><span>' + echapper(e.message) + '</span></div>';
            return;
        }

        zone.innerHTML =
            '<div class="form-card" style="max-width:none;">' +
                '<h2 style="margin-top:0;">' + echapper(societe.nom) + '</h2>' +
                '<p style="color:var(--gris-clair); margin:0;">' +
                    [societe.lignes, societe.escales, societe.contact].filter(Boolean).map(echapper).join(' · ') +
                '</p>' +
                '<div id="m-stats" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:var(--espace-md); margin-top:var(--espace-lg);"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h3>Publier une annonce</h3>' +
                '<div class="grille-champs">' +
                    '<label>Type<select id="m-annonce-type" class="form-select">' +
                        '<option value="arrivee">Arrivée / retard</option>' +
                        '<option value="incident">Incident</option>' +
                        '<option value="disponibilite">Conteneur disponible</option>' +
                    '</select></label>' +
                    '<label>Port<select id="m-annonce-port" class="form-select">' + optionsPorts() + '</select></label>' +
                    '<label>Navire<input id="m-annonce-navire" class="form-input" placeholder="Optionnel"></label>' +
                    '<label>Date concernée<input type="date" id="m-annonce-date" class="form-input"></label>' +
                '</div>' +
                '<label>Message<textarea id="m-annonce-message" class="form-input" rows="3" placeholder="Ex. Le navire arrive à Cotonou le 20 décembre."></textarea></label>' +
                '<button type="button" class="btn btn-primary" id="m-btn-annonce">Publier l\'annonce</button>' +
                '<div id="m-annonces-liste" style="margin-top:var(--espace-md);"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h3>Ajouter une escale</h3>' +
                '<div class="grille-champs">' +
                    '<label>Navire<input id="m-escale-navire" class="form-input" placeholder="Ex. MV Cotonou Express"></label>' +
                    '<label>Port<select id="m-escale-port" class="form-select">' + optionsPorts() + '</select></label>' +
                    '<label>Arrivée<input type="date" id="m-escale-arrivee" class="form-input"></label>' +
                    '<label>Départ<input type="date" id="m-escale-depart" class="form-input"></label>' +
                '</div>' +
                '<label>Note<input id="m-escale-note" class="form-input" placeholder="Optionnel"></label>' +
                '<button type="button" class="btn btn-primary" id="m-btn-escale">Ajouter l\'escale</button>' +
                '<div id="m-escales-liste" style="margin-top:var(--espace-md);"></div>' +

                '<div style="margin-top:var(--espace-lg); padding-top:var(--espace-md); border-top:1px solid var(--bordure);">' +
                    '<h4 style="margin:0 0 var(--espace-sm);">Importer un calendrier</h4>' +
                    '<p style="font-size:.85rem; color:var(--gris-clair); margin:0 0 var(--espace-sm);">' +
                        'Fichier CSV (Excel : « Enregistrer sous » → CSV), une ligne par escale :' +
                        ' <code>navire;port;arrivée;départ;note</code></p>' +
                    '<input type="file" id="m-import" class="form-input" accept=".csv,.txt">' +
                    '<button type="button" class="btn btn-secondary" id="m-btn-import" style="margin-top:var(--espace-sm);">Importer les escales</button>' +
                    '<div id="m-import-resultat" style="margin-top:var(--espace-sm);"></div>' +
                '</div>' +
            '</div>';

        /* Tableau de bord : compteurs mis à jour à chaque rechargement. */
        let cacheAnnonces = [];
        let cacheEscales = [];

        function majStats() {
            const zoneStats = document.getElementById('m-stats');
            if (!zoneStats) return;
            const auj = new Date().toISOString().slice(0, 10);
            const aVenir = cacheEscales.filter(function (e) {
                return (e.depart || e.arrivee || '') >= auj;
            });
            const prochaine = aVenir.filter(e => e.arrivee)
                .sort((a, b) => a.arrivee.localeCompare(b.arrivee))[0];
            zoneStats.innerHTML = [
                ['Annonces', cacheAnnonces.length],
                ['Escales à venir', aVenir.length],
                ['Prochaine arrivée', prochaine ? prochaine.arrivee : '—']
            ].map(function (c) {
                return '<div style="padding:var(--espace-md); border:1px solid var(--bordure); border-radius:var(--rayon-md); text-align:center;">' +
                    '<div style="font-size:1.4rem; font-weight:700; color:var(--lien);">' + echapper(c[1]) + '</div>' +
                    '<div style="font-size:.8rem; color:var(--gris-clair);">' + echapper(c[0]) + '</div>' +
                '</div>';
            }).join('');
        }

        function message(texte, danger) {
            let d = document.getElementById('m-message');
            if (!d) {
                d = document.createElement('div');
                d.id = 'm-message';
                zone.prepend(d);
            }
            d.innerHTML = '<div class="alerte alerte-' + (danger ? 'danger' : 'success') +
                '"><span>' + echapper(texte) + '</span></div>';
            setTimeout(function () { d.innerHTML = ''; }, 5000);
        }

        async function chargerAnnonces() {
            const cible = document.getElementById('m-annonces-liste');
            try {
                const liste = await Api.maritimeAnnonces();
                cacheAnnonces = liste;
                majStats();
                cible.innerHTML = liste.length ? liste.map(function (a) {
                    return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); padding:var(--espace-sm); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<div><strong>' + echapper(a.type) + '</strong> · ' + echapper(a.message) +
                            '<div style="font-size:.8rem; color:var(--gris-clair);">' + echapper(a.creeLe) + '</div></div>' +
                        '<button type="button" class="btn btn-secondary" data-suppr-annonce="' + echapper(a.id) + '" style="min-height:44px; color:var(--rouge); border-color:var(--rouge);">Supprimer</button>' +
                    '</div>';
                }).join('') : '<p>Aucune annonce.</p>';
            } catch (e) {
                cible.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        async function chargerEscales() {
            const cible = document.getElementById('m-escales-liste');
            try {
                const liste = await Api.maritimeEscales();
                cacheEscales = liste;
                majStats();
                cible.innerHTML = liste.length ? liste.map(function (x) {
                    return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); padding:var(--espace-sm); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<div><strong>' + echapper(x.navire) + '</strong> · ' + echapper(x.port) + ' · ' +
                            (x.arrivee ? 'Arrivée ' + echapper(x.arrivee) : '') +
                            (x.depart ? ' → ' + echapper(x.depart) : '') + '</div>' +
                        '<button type="button" class="btn btn-secondary" data-suppr-escale="' + echapper(x.id) + '" style="min-height:44px; color:var(--rouge); border-color:var(--rouge);">Supprimer</button>' +
                    '</div>';
                }).join('') : '<p>Aucune escale.</p>';
            } catch (e) {
                cible.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('m-btn-annonce').addEventListener('click', async function () {
            this.disabled = true;
            try {
                await Api.maritimePublierAnnonce({
                    type: document.getElementById('m-annonce-type').value,
                    port: document.getElementById('m-annonce-port').value,
                    navire: document.getElementById('m-annonce-navire').value,
                    dateAnnonce: document.getElementById('m-annonce-date').value,
                    message: document.getElementById('m-annonce-message').value
                });
                document.getElementById('m-annonce-message').value = '';
                message('Annonce publiée.');
                await chargerAnnonces();
            } catch (e) { message(e.message, true); }
            finally { this.disabled = false; }
        });

        document.getElementById('m-btn-escale').addEventListener('click', async function () {
            this.disabled = true;
            try {
                await Api.maritimePublierEscale({
                    navire: document.getElementById('m-escale-navire').value,
                    port: document.getElementById('m-escale-port').value,
                    arrivee: document.getElementById('m-escale-arrivee').value,
                    depart: document.getElementById('m-escale-depart').value,
                    note: document.getElementById('m-escale-note').value
                });
                ['m-escale-navire', 'm-escale-arrivee', 'm-escale-depart', 'm-escale-note']
                    .forEach(function (id) { document.getElementById(id).value = ''; });
                message('Escale ajoutée.');
                await chargerEscales();
            } catch (e) { message(e.message, true); }
            finally { this.disabled = false; }
        });

        document.getElementById('m-annonces-liste').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-suppr-annonce]');
            if (!b || !confirm('Supprimer cette annonce ?')) return;
            b.disabled = true;
            try {
                await Api.maritimeSupprimerAnnonce(b.dataset.supprAnnonce);
                await chargerAnnonces();
            } catch (err) { b.disabled = false; message(err.message, true); }
        });

        document.getElementById('m-escales-liste').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-suppr-escale]');
            if (!b || !confirm('Supprimer cette escale ?')) return;
            b.disabled = true;
            try {
                await Api.maritimeSupprimerEscale(b.dataset.supprEscale);
                await chargerEscales();
            } catch (err) { b.disabled = false; message(err.message, true); }
        });

        /* Import du calendrier depuis un fichier CSV (Excel). */
        const btnImport = document.getElementById('m-btn-import');
        if (btnImport) {
            btnImport.addEventListener('click', function () {
                const input = document.getElementById('m-import');
                const resultat = document.getElementById('m-import-resultat');
                const fichier = input.files && input.files[0];
                if (!fichier) { resultat.textContent = 'Choisissez d\'abord un fichier.'; return; }

                const lecteur = new FileReader();
                lecteur.onload = async function () {
                    const lignes = String(lecteur.result || '').split(/\r?\n/)
                        .map(l => l.trim()).filter(Boolean);
                    let ok = 0;
                    const erreurs = [];
                    btnImport.disabled = true;
                    for (const ligne of lignes) {
                        const parts = ligne.split(/[;,]/).map(x => x.trim());
                        if (/^navire$/i.test(parts[0] || '')) continue;   /* en-tête */
                        const navire = parts[0], port = parts[1],
                            arrivee = parts[2], depart = parts[3], note = parts[4];
                        if (!navire) { erreurs.push(ligne); continue; }
                        try {
                            await Api.maritimePublierEscale({ navire, port, arrivee, depart, note });
                            ok++;
                        } catch (e) {
                            erreurs.push(ligne + ' (' + e.message + ')');
                        }
                    }
                    btnImport.disabled = false;
                    input.value = '';
                    resultat.innerHTML = '<div class="alerte alerte-' +
                        (erreurs.length ? 'warning' : 'success') + '"><span>' +
                        ok + ' escale(s) importée(s).' +
                        (erreurs.length ? ' ' + erreurs.length + ' ligne(s) refusée(s).' : '') +
                        '</span></div>';
                    await chargerEscales();
                };
                lecteur.readAsText(fichier, 'utf-8');
            });
        }

        chargerAnnonces();
        chargerEscales();
    });
})();
