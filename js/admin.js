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
                '<h2 style="font-size:1.25rem;">Sauvegarde du volume</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Copie chiffrée de la base, gardée sur le volume. Télécharge-la pour la conserver ailleurs.</p>' +
                '<button type="button" class="btn btn-primary" id="btn-sauvegarde" style="min-height:44px;">Créer une sauvegarde</button>' +
                '<div id="sauvegardes-liste" style="margin-top:var(--espace-md);"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Journal des actions</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Les 100 dernières actions d\'administration (vérification, suspension, export…).</p>' +
                '<div id="journal-liste"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Sociétés maritimes</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Annuaire affiché aux utilisateurs : lignes desservies, escales et contact.</p>' +
                '<div class="grille-champs">' +
                    '<label>Nom<input id="maritime-nom" class="form-input" placeholder="Ex. Maersk Bénin"></label>' +
                    '<label>Lignes desservies<input id="maritime-lignes" class="form-input" placeholder="Ex. Cotonou – Lagos – Tema"></label>' +
                    '<label>Escales<input id="maritime-escales" class="form-input" placeholder="Ex. Cotonou, Lomé, Abidjan"></label>' +
                    '<label>Contact<input id="maritime-contact" class="form-input" placeholder="Téléphone ou e-mail"></label>' +
                    '<label>Site<input id="maritime-site" class="form-input" placeholder="https://… (optionnel)"></label>' +
                    '<label>E-mail du compte<input id="maritime-email" class="form-input" placeholder="contact@societe.com (optionnel)"></label>' +
                    '<label>Mot de passe du compte<input id="maritime-mdp" class="form-input" type="password" placeholder="8 caractères min., lettre + chiffre"></label>' +
                '</div>' +
                '<p class="aide-champ">Avec un e-mail et un mot de passe, un accès à l\'espace maritime est créé pour cette société.</p>' +
                '<button type="button" class="btn btn-primary" id="btn-maritime" style="margin-top:var(--espace-sm);">Ajouter la société</button>' +
                '<div id="maritimes-liste" style="margin-top:var(--espace-md);"></div>' +
            '</div>' +

            '<div class="form-card" style="max-width:none; margin-top:var(--espace-xl);">' +
                '<h2 style="font-size:1.25rem;">Calendrier des escales</h2>' +
                '<p style="color:var(--gris-clair); font-size:.9rem;">Dates d\'arrivée et de départ des navires, affichées aux utilisateurs.</p>' +
                '<div class="grille-champs">' +
                    '<label>Société<input id="escale-societe" class="form-input" placeholder="Ex. Maersk Bénin"></label>' +
                    '<label>Navire<input id="escale-navire" class="form-input" placeholder="Ex. MV Cotonou Express"></label>' +
                    '<label>Port<select id="escale-port" class="form-select"><option value="">Tous les ports</option>' +
                        ((typeof CONFIG !== 'undefined' && CONFIG.PAYS_UEMOA)
                            ? CONFIG.PAYS_UEMOA.map(function (p) {
                                return '<option value="' + p.code + '">' + p.nom + '</option>';
                            }).join('')
                            : '') +
                    '</select></label>' +
                    '<label>Arrivée<input type="date" id="escale-arrivee" class="form-input"></label>' +
                    '<label>Départ<input type="date" id="escale-depart" class="form-input"></label>' +
                '</div>' +
                '<label>Note<textarea id="escale-note" class="form-input" rows="2" placeholder="Ex. Retard estimé de 2 jours."></textarea></label>' +
                '<button type="button" class="btn btn-primary" id="btn-escale" style="margin-top:var(--espace-sm);">Ajouter l\'escale</button>' +
                '<div id="escales-liste" style="margin-top:var(--espace-md);"></div>' +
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
                '<div id="admin-fiche" style="margin-top:var(--espace-md);"></div>' +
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

        /* ---------- Sauvegardes du volume ---------- */
        async function chargerSauvegardes() {
            const zone = document.getElementById('sauvegardes-liste');
            try {
                const r = await Api.admin('/sauvegardes');
                if (!r.configure) {
                    zone.innerHTML = '<div class="alerte alerte-warning"><span>' +
                        'SECRET_SAUVEGARDE n\'est pas configuré : la sauvegarde chiffrée est indisponible.</span></div>';
                    return;
                }
                const liste = r.sauvegardes || [];
                zone.innerHTML = liste.length ? liste.map(function (s) {
                    return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); align-items:center; padding:6px 0; border-bottom:1px solid var(--bordure); font-size:.85rem;">' +
                        '<span>' + echapper(s.nom) +
                            ' <span style="color:var(--gris-clair);">(' + Math.round(s.taille / 1024) + ' Ko)</span></span>' +
                        '<a class="btn btn-secondary" href="/api/admin/sauvegardes/' + encodeURIComponent(s.nom) +
                            '" style="min-height:44px; padding:.4rem .8rem;">Télécharger</a>' +
                    '</div>';
                }).join('') : '<p>Aucune sauvegarde.</p>';
            } catch (e) {
                zone.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('btn-sauvegarde').addEventListener('click', async function () {
            const bouton = this;
            bouton.disabled = true;
            try {
                await Api.admin('/sauvegarde', { methode: 'POST' });
                await chargerSauvegardes();
            } catch (e) {
                alert(e.message);
            } finally {
                bouton.disabled = false;
            }
        });

        /* ---------- Journal des actions ---------- */
        async function chargerJournal() {
            const zone = document.getElementById('journal-liste');
            try {
                const r = await Api.admin('/journal');
                const liste = r.entrees || [];
                zone.innerHTML = liste.length ? liste.map(function (e) {
                    return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); padding:6px 0; border-bottom:1px solid var(--bordure); font-size:.85rem;">' +
                        '<span><strong>' + echapper(e.action) + '</strong>' +
                            (e.details ? ' · ' + echapper(e.details) : '') +
                            (e.cible ? ' <span style="color:var(--gris-clair);">(' + echapper(e.cible) + ')</span>' : '') +
                        '</span>' +
                        '<span style="color:var(--gris-clair); white-space:nowrap;">' +
                            echapper(e.admin) + ' · ' + echapper(e.creeLe) + '</span>' +
                    '</div>';
                }).join('') : '<p>Journal vide.</p>';
            } catch (e) {
                zone.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        /* ---------- Sociétés maritimes ---------- */
        async function chargerMaritimes() {
            const zone = document.getElementById('maritimes-liste');
            try {
                const r = await Api.admin('/maritimes');
                const liste = r.societes || [];
                zone.innerHTML = liste.length ? liste.map(function (s) {
                    return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); align-items:flex-start; padding:var(--espace-sm); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<div><strong>' + echapper(s.nom) + '</strong>' +
                            (s.lignes ? ' · ' + echapper(s.lignes) : '') +
                            '<div style="font-size:.85rem; color:var(--gris-clair);">' +
                                [s.escales, s.contact, s.site].filter(Boolean).map(echapper).join(' · ') +
                            '</div></div>' +
                        '<button type="button" class="btn btn-secondary" data-suppr-maritime="' + echapper(s.id) + '" style="color:var(--rouge); border-color:var(--rouge); min-height:44px;">Supprimer</button>' +
                    '</div>';
                }).join('') : '<p>Aucune société enregistrée.</p>';
            } catch (e) {
                zone.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('btn-maritime').addEventListener('click', async function () {
            const bouton = this;
            bouton.disabled = true;
            try {
                await Api.admin('/maritimes', {
                    methode: 'POST',
                    corps: {
                        nom: document.getElementById('maritime-nom').value,
                        lignes: document.getElementById('maritime-lignes').value,
                        escales: document.getElementById('maritime-escales').value,
                        contact: document.getElementById('maritime-contact').value,
                        site: document.getElementById('maritime-site').value,
                        email: document.getElementById('maritime-email').value,
                        motDePasse: document.getElementById('maritime-mdp').value
                    }
                });
                ['maritime-nom', 'maritime-lignes', 'maritime-escales', 'maritime-contact', 'maritime-site', 'maritime-email', 'maritime-mdp']
                    .forEach(id => { document.getElementById(id).value = ''; });
                await chargerMaritimes();
            } catch (e) {
                alert(e.message);
            } finally {
                bouton.disabled = false;
            }
        });

        document.getElementById('maritimes-liste').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-suppr-maritime]');
            if (!b) return;
            if (!confirm('Supprimer cette société ?')) return;
            b.disabled = true;
            try {
                await Api.admin('/maritimes/' + encodeURIComponent(b.dataset.supprMaritime), { methode: 'DELETE' });
                await chargerMaritimes();
            } catch (err) {
                b.disabled = false;
                alert(err.message);
            }
        });

        /* ---------- Escales des navires ---------- */
        async function chargerEscales() {
            const zone = document.getElementById('escales-liste');
            try {
                const r = await Api.admin('/escales');
                const liste = r.escales || [];
                zone.innerHTML = liste.length ? liste.map(function (e) {
                    return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); align-items:flex-start; padding:var(--espace-sm); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<div><strong>' + echapper(e.navire || e.societe) + '</strong>' +
                            (e.societe && e.navire ? ' · ' + echapper(e.societe) : '') +
                            (e.port ? ' · ' + echapper(e.port) : '') +
                            '<div style="font-size:.85rem; color:var(--gris-clair);">' +
                                (e.arrivee ? 'Arrivée ' + echapper(e.arrivee) : 'Arrivée ?') +
                                (e.depart ? ' · Départ ' + echapper(e.depart) : '') +
                                (e.note ? ' · ' + echapper(e.note) : '') +
                            '</div></div>' +
                        '<button type="button" class="btn btn-secondary" data-suppr-escale="' + echapper(e.id) + '" style="color:var(--rouge); border-color:var(--rouge); min-height:44px;">Supprimer</button>' +
                    '</div>';
                }).join('') : '<p>Aucune escale enregistrée.</p>';
            } catch (e) {
                zone.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('btn-escale').addEventListener('click', async function () {
            const bouton = this;
            bouton.disabled = true;
            try {
                await Api.admin('/escales', {
                    methode: 'POST',
                    corps: {
                        societe: document.getElementById('escale-societe').value,
                        navire: document.getElementById('escale-navire').value,
                        port: document.getElementById('escale-port').value,
                        arrivee: document.getElementById('escale-arrivee').value,
                        depart: document.getElementById('escale-depart').value,
                        note: document.getElementById('escale-note').value
                    }
                });
                ['escale-societe', 'escale-navire', 'escale-arrivee', 'escale-depart', 'escale-note']
                    .forEach(id => { document.getElementById(id).value = ''; });
                await chargerEscales();
            } catch (e) {
                alert(e.message);
            } finally {
                bouton.disabled = false;
            }
        });

        document.getElementById('escales-liste').addEventListener('click', async function (e) {
            const b = e.target.closest('button[data-suppr-escale]');
            if (!b) return;
            if (!confirm('Supprimer cette escale ?')) return;
            b.disabled = true;
            try {
                await Api.admin('/escales/' + encodeURIComponent(b.dataset.supprEscale), { methode: 'DELETE' });
                await chargerEscales();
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
                        '<div style="display:flex; gap:var(--espace-sm); flex-wrap:wrap;">' +
                            '<button type="button" class="btn btn-secondary" data-fiche="' + echapper(x.id) + '" style="font-size:.85rem; padding:.5rem .9rem; min-height:44px;">Voir la fiche</button>' +
                            '<button type="button" class="btn btn-secondary" data-reset="' + echapper(x.id) + '" data-email="' + echapper(x.email) + '" style="font-size:.85rem; padding:.5rem .9rem; min-height:44px;">Réinitialiser le mot de passe</button>' +
                        '</div>' +
                    '</div>';
                }).join('');
            } catch (e) {
                cible.innerHTML = '<p>' + echapper(e.message) + '</p>';
            }
        }

        document.getElementById('admin-chercher').addEventListener('click', chercherUtilisateurs);

        /* ---------- Fiche détaillée, suspension, export ---------- */
        async function ouvrirFiche(id) {
            const zone = document.getElementById('admin-fiche');
            zone.innerHTML = '<p>Chargement…</p>';
            let f;
            try {
                f = await Api.admin('/comptes/' + encodeURIComponent(id));
            } catch (e) {
                zone.innerHTML = '<p>' + echapper(e.message) + '</p>';
                return;
            }
            const u = f.utilisateur || {};
            const pastilles = [
                ['Rôle', u.role],
                ['Admin', u.estAdmin ? 'oui' : 'non'],
                ['Maritime', u.estMaritime ? 'oui' : 'non'],
                ['Compte', u.actif ? 'actif' : 'suspendu']
            ];
            const compteurs = [
                ['Dossiers client', (f.dossiersClient || []).length],
                ['Dossiers transitaire', (f.dossiersTransitaire || []).length],
                ['Paiements', (f.paiements || []).length],
                ['Notifications', f.notifications || 0]
            ];

            zone.innerHTML =
                '<div style="padding:var(--espace-md); border:2px solid var(--lien); border-radius:var(--rayon-md);">' +
                    '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); flex-wrap:wrap; align-items:flex-start;">' +
                        '<div><strong style="font-size:1.05rem;">' + echapper(u.nom) + '</strong>' +
                            '<div style="font-size:.85rem; color:var(--gris-clair);">' + echapper(u.email) +
                                (u.telephone ? ' · ' + echapper(u.telephone) : '') +
                                (u.pays ? ' · ' + echapper(u.pays) : '') + '</div></div>' +
                        '<button type="button" class="btn btn-secondary" id="admin-fermer-fiche" style="min-height:44px;">Fermer</button>' +
                    '</div>' +
                    '<p style="margin:var(--espace-sm) 0;">' + pastilles.map(function (p) {
                        return '<span class="badge transit" style="margin-right:6px;">' +
                            p[0] + ' : ' + echapper(p[1]) + '</span>';
                    }).join('') + '</p>' +
                    (f.transitaire ? '<p style="margin:0 0 4px;"><strong>Société :</strong> ' + echapper(f.transitaire.societe) +
                        ' · vérification : ' + echapper(f.transitaire.statutVerification) + ' · ' +
                        f.transitaire.noteMoyenne + ' ★ (' + f.transitaire.nombreAvis + ')</p>' : '') +
                    (f.abonnement ? '<p style="margin:0 0 4px;"><strong>Abonnement :</strong> ' + echapper(f.abonnement.statut) +
                        (f.abonnement.fin ? ' jusqu\'au ' + echapper(f.abonnement.fin) : '') + '</p>' : '') +
                    '<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:var(--espace-sm); margin:var(--espace-md) 0;">' +
                        compteurs.map(function (x) {
                            return '<div style="padding:8px; border:1px solid var(--bordure); border-radius:8px; text-align:center;">' +
                                '<strong>' + x[1] + '</strong>' +
                                '<div style="font-size:.75rem; color:var(--gris-clair);">' + x[0] + '</div></div>';
                        }).join('') +
                    '</div>' +
                    '<h4 style="margin:var(--espace-md) 0 var(--espace-sm);">Derniers messages</h4>' +
                    ((f.messages || []).length
                        ? f.messages.slice(0, 10).map(function (m) {
                            return '<div style="font-size:.85rem; border-bottom:1px solid var(--bordure); padding:4px 0;">' +
                                echapper(m.texte) + ' <span style="color:var(--gris-clair);">· ' + echapper(m.cree_le) + '</span></div>';
                        }).join('')
                        : '<p style="margin:0;">Aucun message.</p>') +
                    '<div style="display:flex; gap:var(--espace-sm); flex-wrap:wrap; margin-top:var(--espace-md);">' +
                        '<button type="button" class="btn ' + (u.actif ? 'btn-secondary' : 'btn-primary') + '" id="admin-suspendre" style="min-height:44px;">' +
                            (u.actif ? 'Suspendre le compte' : 'Réactiver le compte') + '</button>' +
                        '<button type="button" class="btn btn-secondary" id="admin-exporter" style="min-height:44px;">Exporter les données (JSON)</button>' +
                    '</div>' +
                    '<div id="admin-fiche-msg" style="margin-top:var(--espace-sm);"></div>' +
                '</div>';

            document.getElementById('admin-fermer-fiche').addEventListener('click', function () {
                zone.innerHTML = '';
            });

            document.getElementById('admin-suspendre').addEventListener('click', async function () {
                const bouton = this;
                const suspendre = !!u.actif;
                if (!confirm(suspendre
                    ? 'Suspendre ' + u.email + ' ? Ses sessions seront fermées.'
                    : 'Réactiver ' + u.email + ' ?')) return;
                bouton.disabled = true;
                try {
                    await Api.admin('/comptes/' + encodeURIComponent(u.id) + '/suspension', {
                        methode: 'POST', corps: { suspendre: suspendre }
                    });
                    await ouvrirFiche(u.id);
                } catch (e) {
                    bouton.disabled = false;
                    document.getElementById('admin-fiche-msg').innerHTML =
                        '<div class="alerte alerte-danger"><span>' + echapper(e.message) + '</span></div>';
                }
            });

            document.getElementById('admin-exporter').addEventListener('click', async function () {
                const bouton = this;
                bouton.disabled = true;
                try {
                    const donnees = await Api.admin('/comptes/' + encodeURIComponent(u.id) + '/export');
                    const url = URL.createObjectURL(new Blob(
                        [JSON.stringify(donnees, null, 2)], { type: 'application/json' }));
                    const lien = document.createElement('a');
                    lien.href = url;
                    lien.download = 'vyrixcoli-compte-' + u.id + '-' + new Date().toISOString().slice(0, 10) + '.json';
                    document.body.appendChild(lien);
                    lien.click();
                    lien.remove();
                    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
                } catch (e) {
                    document.getElementById('admin-fiche-msg').innerHTML =
                        '<div class="alerte alerte-danger"><span>' + echapper(e.message) + '</span></div>';
                } finally {
                    bouton.disabled = false;
                }
            });
        }

        document.getElementById('admin-utilisateurs').addEventListener('click', async function (e) {
            const bFiche = e.target.closest('button[data-fiche]');
            if (bFiche) { await ouvrirFiche(bFiche.dataset.fiche); return; }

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
        chargerMaritimes();
        chargerEscales();
        chargerJournal();
        chargerSauvegardes();
    });
})();
