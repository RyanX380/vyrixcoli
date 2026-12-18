/* ============================================================
   VyRixcoli — admin.js
   Page d'administration : résumé, vérification des transitaires,
   messages de contact, réinitialisation de mot de passe.
   Le serveur revérifie le droit est_admin sur chaque appel.
   ============================================================ */

(function () {
    'use strict';

    function echapper(v) {
        return String(v === null || v === undefined ? '' : v)
            .replace(/[&<>"']/g, function (c) {
                return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
            });
    }

    document.addEventListener('DOMContentLoaded', function () {
        const u = Auth.utilisateurCourant();
        if (!u || !u.estAdmin) {
            window.location.href = VYR.prefixe() + 'acces-refuse.html';
            return;
        }

        const zone = document.getElementById('contenu-admin');
        if (!zone) return;

        zone.innerHTML =
            '<div class="form-card" style="max-width:none;">' +
                '<h2 style="font-size:1.25rem;">Résumé</h2>' +
                '<div id="admin-resume" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:var(--espace-md);"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Transitaires</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Un transitaire vérifié devient visible par les clients.</p>' +
                '<div id="admin-transitaires"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Messages de contact</h2>' +
                '<div id="admin-messages"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Annonces maritimes</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Arrivée d\'un navire, incident ou conteneur disponible : l\'annonce s\'affiche aux utilisateurs.</p>' +
                '<div class="grille-champs">' +
                    '<label>Société maritime<input id="annonce-societe" class="form-input" placeholder="Ex. Maersk Bénin"></label>' +
                    '<label>Port<select id="annonce-port" class="form-select"><option value="">Tous les ports</option>' +
                        ((typeof CONFIG !== 'undefined' && CONFIG.PAYS_UEMOA)
                            ? CONFIG.PAYS_UEMOA.map(function (p) {
                                return '<option value="' + p.code + '">' + p.nom + '</option>';
                            }).join('')
                            : '') +
                    '</select></label>' +
                    '<label>Type<select id="annonce-type" class="form-select">' +
                        '<option value="arrivee">Arrivée / retard</option>' +
                        '<option value="incident">Incident</option>' +
                        '<option value="disponibilite">Conteneur disponible</option>' +
                    '</select></label>' +
                    '<label>Navire<input id="annonce-navire" class="form-input" placeholder="Optionnel"></label>' +
                    '<label>Date concernée<input type="date" id="annonce-date" class="form-input"></label>' +
                '</div>' +
                '<label>Message<textarea id="annonce-message" class="form-input" rows="3" placeholder="Ex. Le navire Maersk arrive à Cotonou le 20 décembre."></textarea></label>' +
                '<button type="button" class="btn btn-primary" id="btn-annonce" style="margin-top:var(--espace-sm);">Publier l\'annonce</button>' +
                '<div id="annonces-liste" style="margin-top:var(--espace-md);"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Décorations saisonnières</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Applique le thème d\'une fête sur tout le site, ou coupe-le complètement.</p>' +
                '<div style="display:flex; gap:var(--espace-sm); flex-wrap:wrap; align-items:center;">' +
                    '<select id="admin-saison" class="form-select" style="flex:1 1 220px;"></select>' +
                    '<button type="button" class="btn btn-primary" id="admin-saison-enregistrer" style="min-height:44px;">Enregistrer</button>' +
                '</div>' +
                '<div id="admin-saison-msg" style="margin-top:var(--espace-sm);"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Mot de passe oublié</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Cherchez le compte par e-mail ou nom, puis générez un mot de passe temporaire à transmettre vous-même.</p>' +
                '<div style="display:flex; gap:var(--espace-sm); flex-wrap:wrap;">' +
                    '<input type="search" id="admin-recherche" class="form-input" placeholder="e-mail ou nom (3 caractères min.)" style="flex:1 1 220px;">' +
                    '<button type="button" class="btn btn-primary" id="admin-chercher">Chercher</button>' +
                '</div>' +
                '<div id="admin-utilisateurs" style="margin-top:var(--espace-md);"></div>' +
            '</div>';

        /* ---------- Résumé ---------- */
        async function chargerResume() {
            const cible = document.getElementById('admin-resume');
            try {
                const r = await Api.admin('/resume');
                const cartes = [
                    ['Utilisateurs', r.utilisateurs],
                    ['Transitaires en attente', r.transitairesEnAttente],
                    ['Transitaires vérifiés', r.transitairesVerifies],
                    ['Messages non lus', r.messagesNonLus],
                    ['Dossiers', r.dossiers]
                ];
                cible.innerHTML = cartes.map(function (c) {
                    return '<div style="padding:var(--espace-md); border:1px solid var(--bordure); border-radius:var(--rayon-md); text-align:center;">' +
                        '<div style="font-size:1.6rem; font-weight:700; color:var(--lien);">' + echapper(c[1]) + '</div>' +
                        '<div style="font-size:.8rem; color:var(--gris-clair);">' + echapper(c[0]) + '</div>' +
                    '</div>';
                }).join('');
            } catch (e) {
                cible.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        /* ---------- Transitaires ---------- */
        function boutonVerif(id, statut, libelle) {
            return '<button type="button" class="btn ' +
                (statut === 'verifie' ? 'btn-primary' : 'btn-secondary') +
                '" data-verif="' + statut + '" data-id="' + echapper(id) + '" ' +
                'style="font-size:.85rem; padding:.5rem .9rem; min-height:44px;">' + libelle + '</button>';
        }

        async function chargerTransitaires() {
            const cible = document.getElementById('admin-transitaires');
            try {
                const r = await Api.admin('/transitaires');
                const liste = r.transitaires || [];
                if (!liste.length) { cible.innerHTML = '<p>Aucun transitaire.</p>'; return; }
                cible.innerHTML = liste.map(function (t) {
                    return '<div style="padding:var(--espace-md); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<strong>' + echapper(t.societe) + '</strong> — ' + echapper(t.nom) +
                        '<div style="font-size:.85rem; color:var(--gris-clair);">' + echapper(t.email) +
                            (t.telephone ? ' · ' + echapper(t.telephone) : '') +
                            ' · Statut : <strong>' + echapper(t.statutVerification) + '</strong></div>' +
                        '<div style="margin-top:var(--espace-sm); display:flex; gap:var(--espace-sm); flex-wrap:wrap;">' +
                            boutonVerif(t.id, 'verifie', 'Vérifier') +
                            boutonVerif(t.id, 'refuse', 'Refuser') +
                            boutonVerif(t.id, 'en_attente', 'Remettre en attente') +
                        '</div>' +
                    '</div>';
                }).join('');
            } catch (e) {
                cible.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('admin-transitaires').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-verif]');
            if (!b) return;
            b.disabled = true;
            try {
                await Api.admin('/transitaires/' + encodeURIComponent(b.dataset.id) + '/verification', {
                    methode: 'POST', corps: { statut: b.dataset.verif }
                });
                await Promise.all([chargerTransitaires(), chargerResume()]);
            } catch (err) {
                b.disabled = false;
                alert(err.message);
            }
        });

        /* ---------- Messages de contact ---------- */
        async function chargerMessages() {
            const cible = document.getElementById('admin-messages');
            try {
                const r = await Api.admin('/messages');
                const liste = r.messages || [];
                if (!liste.length) { cible.innerHTML = '<p>Aucun message.</p>'; return; }
                cible.innerHTML = liste.map(function (m) {
                    return '<div style="padding:var(--espace-md); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);' +
                            (m.lu ? '' : ' border-left:3px solid var(--lien);') + '">' +
                        '<div><strong>' + echapper(m.sujet || 'Sans objet') + '</strong> · ' +
                            echapper(m.nom || 'Anonyme') + ' &lt;' + echapper(m.email) + '&gt;</div>' +
                        '<div style="font-size:.8rem; color:var(--gris-clair);">' + echapper(m.cree_le) + '</div>' +
                        '<p style="white-space:pre-wrap; margin:var(--espace-sm) 0;">' + echapper(m.message) + '</p>' +
                        (m.lu
                            ? '<span style="font-size:.8rem; color:var(--gris-clair);">Lu</span>'
                            : '<button type="button" class="btn btn-secondary" data-lu="' + echapper(m.id) + '" style="font-size:.85rem; padding:.5rem .9rem; min-height:44px;">Marquer comme lu</button>') +
                    '</div>';
                }).join('');
            } catch (e) {
                cible.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('admin-messages').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-lu]');
            if (!b) return;
            b.disabled = true;
            try {
                await Api.admin('/messages/' + encodeURIComponent(b.dataset.lu) + '/lu', { methode: 'POST' });
                await Promise.all([chargerMessages(), chargerResume()]);
            } catch (err) {
                b.disabled = false;
                alert(err.message);
            }
        });

        /* ---------- Annonces maritimes ---------- */
        async function chargerAnnonces() {
            const zone = document.getElementById('annonces-liste');
            try {
                const r = await Api.admin('/annonces');
                const liste = r.annonces || [];
                zone.innerHTML = liste.length ? liste.map(function (a) {
                    return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); align-items:flex-start; padding:var(--espace-sm); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<div><strong>' + echapper(a.societe) + '</strong> · ' +
                            echapper(a.port || 'tous ports') + ' · ' + echapper(a.type) +
                            (a.dateAnnonce ? ' · ' + echapper(a.dateAnnonce) : '') +
                            '<div style="font-size:.85rem; color:var(--gris-clair);">' + echapper(a.message) + '</div></div>' +
                        '<button type="button" class="btn btn-secondary" data-suppr-annonce="' + echapper(a.id) + '" style="color:var(--rouge); border-color:var(--rouge); min-height:44px;">Supprimer</button>' +
                    '</div>';
                }).join('') : '<p>Aucune annonce.</p>';
            } catch (e) {
                zone.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('btn-annonce').addEventListener('click', async function () {
            const bouton = this;
            bouton.disabled = true;
            try {
                await Api.admin('/annonces', {
                    methode: 'POST',
                    corps: {
                        societe: document.getElementById('annonce-societe').value,
                        port: document.getElementById('annonce-port').value,
                        type: document.getElementById('annonce-type').value,
                        navire: document.getElementById('annonce-navire').value,
                        dateAnnonce: document.getElementById('annonce-date').value,
                        message: document.getElementById('annonce-message').value
                    }
                });
                document.getElementById('annonce-message').value = '';
                await chargerAnnonces();
            } catch (e) {
                alert(e.message);
            } finally {
                bouton.disabled = false;
            }
        });

        document.getElementById('annonces-liste').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-suppr-annonce]');
            if (!b) return;
            if (!confirm('Supprimer cette annonce ?')) return;
            b.disabled = true;
            try {
                await Api.admin('/annonces/' + encodeURIComponent(b.dataset.supprAnnonce), { methode: 'DELETE' });
                await chargerAnnonces();
            } catch (err) {
                b.disabled = false;
                alert(err.message);
            }
        });

        /* ---------- Décorations saisonnières ---------- */
        async function chargerSaison() {
            const sel = document.getElementById('admin-saison');
            try {
                const r = await Api.admin('/saison');
                sel.innerHTML = (r.valeurs || []).map(function (v) {
                    return '<option value="' + echapper(v.id) + '"' +
                        (v.id === r.choix ? ' selected' : '') + '>' +
                        echapper(v.libelle) + '</option>';
                }).join('');
            } catch (e) {
                sel.innerHTML = '<option value="">' + echapper(e.message) + '</option>';
            }
        }

        document.getElementById('admin-saison-enregistrer').addEventListener('click', async function () {
            const sel = document.getElementById('admin-saison');
            const msg = document.getElementById('admin-saison-msg');
            const bouton = this;
            bouton.disabled = true;
            try {
                const r = await Api.admin('/saison', {
                    methode: 'POST', corps: { choix: sel.value }
                });
                msg.innerHTML = '<div class="alerte alerte-success"><span>' +
                    echapper(r.message || 'Saison enregistrée.') + '</span></div>';
            } catch (e) {
                msg.innerHTML = '<div class="alerte alerte-danger"><span>' +
                    echapper(e.message) + '</span></div>';
            } finally {
                bouton.disabled = false;
            }
        });

        /* ---------- Mot de passe oublié ---------- */
        async function chercherUtilisateurs() {
            const q = document.getElementById('admin-recherche').value.trim();
            const cible = document.getElementById('admin-utilisateurs');
            if (q.length < 3) { cible.innerHTML = '<p>Entrez au moins 3 caractères.</p>'; return; }
            try {
                const r = await Api.admin('/utilisateurs?q=' + encodeURIComponent(q));
                const liste = r.utilisateurs || [];
                if (!liste.length) { cible.innerHTML = '<p>Aucun compte trouvé.</p>'; return; }
                cible.innerHTML = liste.map(function (x) {
                    return '<div style="padding:var(--espace-md); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm); display:flex; gap:var(--espace-sm); flex-wrap:wrap; align-items:center; justify-content:space-between;">' +
                        '<div><strong>' + echapper(x.nom) + '</strong> · ' + echapper(x.role) +
                            (x.est_admin ? ' · admin' : '') +
                            '<div style="font-size:.85rem; color:var(--gris-clair);">' + echapper(x.email) + '</div></div>' +
                        '<button type="button" class="btn btn-secondary" data-reset="' + echapper(x.id) + '" data-email="' + echapper(x.email) + '" style="font-size:.85rem; padding:.5rem .9rem; min-height:44px;">Réinitialiser le mot de passe</button>' +
                    '</div>';
                }).join('');
            } catch (e) {
                cible.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('admin-chercher').addEventListener('click', chercherUtilisateurs);

        document.getElementById('admin-utilisateurs').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-reset]');
            if (!b) return;
            if (!confirm('Réinitialiser le mot de passe de ' + b.dataset.email + ' ?\nSes sessions seront fermées.')) return;
            b.disabled = true;
            const cible = document.getElementById('admin-utilisateurs');
            try {
                const r = await Api.admin('/utilisateurs/' + encodeURIComponent(b.dataset.reset) + '/mot-de-passe', { methode: 'POST' });
                cible.innerHTML = '<div class="alerte alerte-success"><span>' +
                    'Mot de passe temporaire de <strong>' + echapper(b.dataset.email) + '</strong> : ' +
                    '<strong style="user-select:all;">' + echapper(r.motDePasse) + '</strong><br>' +
                    'Transmettez-le maintenant : il ne sera plus affiché.</span></div>';
            } catch (err) {
                b.disabled = false;
                alert(err.message);
            }
        });

        /* ---------- Démarrage ---------- */
        chargerResume();
        chargerTransitaires();
        chargerMessages();
        chargerSaison();
        chargerAnnonces();
    });
})();
