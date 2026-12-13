/* ============================================================
   VyRixcoli — compte.js
   Page compte : profil du client avec adresse par défaut.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u) return;

        const isClient = u.role === 'client';

        let html = '<h2 style="font-size:1.25rem;">Profil</h2>' +
            '<div style="display:flex; align-items:center; gap:var(--espace-lg); margin-bottom:var(--espace-xl);">' +
                '<div class="transitaire-logo" style="width:64px; height:64px; font-size:1.3rem; border-radius:50%;">' + Auth.initiales(u.nom) + '</div>' +
                '<div><strong style="color:var(--titre); font-size:1.1rem;">' + u.nom + '</strong>' +
                '<div style="font-size:.85rem; color:var(--gris-clair);">' + (isClient ? 'Client' : 'Transitaire') + ' • ' + u.email + '</div></div>' +
            '</div>';

        if (isClient) {
            html += '<form id="form-profil" novalidate>' +
                '<fieldset class="form-section">' +
                    '<legend class="titre-section">Informations personnelles</legend>' +
                    '<div class="grille-champs">' +
                        '<label for="profil-nom">Nom complet' +
                            '<input type="text" id="profil-nom" class="form-input" value="' + (u.nom || '') + '" autocomplete="name">' +
                        '</label>' +
                        '<label for="profil-email">E-mail' +
                            '<input type="email" id="profil-email" class="form-input" value="' + (u.email || '') + '" autocomplete="email">' +
                        '</label>' +
                        '<label for="profil-telephone">Téléphone' +
                            '<input type="tel" id="profil-telephone" class="form-input" value="' + (u.telephone || '') + '" placeholder="Indicatif + numéro" autocomplete="tel" inputmode="tel">' +
                        '</label>' +
                        '<label for="profil-pays">Pays' +
                            '<select id="profil-pays" class="form-select"><option value="">— Choisir —</option></select>' +
                        '</label>' +
                    '</div>' +
                '</fieldset>' +
                '<fieldset class="form-section">' +
                    '<legend class="titre-section">Adresse de livraison par défaut</legend>' +
                    '<div class="grille-champs">' +
                        '<label for="profil-adresse">Adresse' +
                            '<input type="text" id="profil-adresse" class="form-input" placeholder="Rue, quartier...">' +
                        '</label>' +
                        '<label for="profil-ville">Ville' +
                            '<input type="text" id="profil-ville" class="form-input" placeholder="Ville">' +
                        '</label>' +
                    '</div>' +
                '</fieldset>' +
                '<button type="submit" class="btn btn-primary btn-pleine">Enregistrer</button>' +
            '</form>';
        }

        /* ---------- Mot de passe ---------- */
        html += '<fieldset class="form-section" style="margin-top:var(--espace-lg);">' +
            '<legend class="titre-section">Mot de passe</legend>' +
            '<p style="font-size:.85rem; color:var(--gris-clair); margin-bottom:var(--espace-md);">' +
                'Le changement est immédiat et ferme vos autres sessions. ' +
                'Choisissez au moins 8 caractères, avec une lettre et un chiffre.</p>' +
            '<form id="form-mdp" novalidate>' +
                '<label for="mdp-ancien">Mot de passe actuel' +
                    '<input type="password" id="mdp-ancien" class="form-input" autocomplete="current-password" required>' +
                '</label>' +
                '<label for="mdp-nouveau">Nouveau mot de passe' +
                    '<input type="password" id="mdp-nouveau" class="form-input" autocomplete="new-password" required>' +
                '</label>' +
                '<label for="mdp-confirmation">Confirmer le nouveau mot de passe' +
                    '<input type="password" id="mdp-confirmation" class="form-input" autocomplete="new-password" required>' +
                '</label>' +
                '<div id="msg-mdp" style="margin-top:var(--espace-md);"></div>' +
                '<button type="submit" class="btn btn-primary btn-pleine" id="btn-mdp" style="margin-top:var(--espace-md);">Modifier mon mot de passe</button>' +
            '</form>' +
        '</fieldset>';

        document.getElementById('contenu-compte').innerHTML = html;

        /* ---------- Mot de passe ---------- */
        const formMdp = document.getElementById('form-mdp');
        if (formMdp) {
            const msg = document.getElementById('msg-mdp');
            const bouton = document.getElementById('btn-mdp');
            formMdp.addEventListener('submit', async function (e) {
                e.preventDefault();
                const ancien = document.getElementById('mdp-ancien').value;
                const nouveau = document.getElementById('mdp-nouveau').value;
                const confirmation = document.getElementById('mdp-confirmation').value;

                msg.innerHTML = '';
                if (!ancien || !nouveau) {
                    msg.innerHTML = '<div class="alerte alerte-danger"><span>Renseignez les deux champs.</span></div>';
                    return;
                }
                if (nouveau !== confirmation) {
                    msg.innerHTML = '<div class="alerte alerte-danger"><span>Les deux saisies ne correspondent pas.</span></div>';
                    return;
                }
                if (nouveau.length < 8 || !/[a-zA-Z]/.test(nouveau) || !/[0-9]/.test(nouveau)) {
                    msg.innerHTML = '<div class="alerte alerte-danger"><span>Le mot de passe doit faire au moins 8 caractères, avec une lettre et un chiffre.</span></div>';
                    return;
                }

                bouton.disabled = true;
                try {
                    const r = await Api.changerMotDePasse(ancien, nouveau);
                    msg.innerHTML = '<div class="alerte alerte-success"><span>' + r.message +
                        ' <a href="' + VYR.prefixe() + 'connexion.html">Se connecter</a></span></div>';
                    formMdp.reset();
                    bouton.textContent = 'Mot de passe modifié';
                } catch (err) {
                    msg.innerHTML = '<div class="alerte alerte-danger"><span>' + err.message + '</span></div>';
                    bouton.disabled = false;
                }
            });
        }

        // Remplir les champs
        const selPays = document.getElementById('profil-pays');
        if (selPays) {
            CONFIG.PAYS_UEMOA.forEach(p => selPays.insertAdjacentHTML('beforeend', '<option value="' + p.code + '">' + p.nom + '</option>'));
            selPays.value = u.pays || '';
        }

        // Soumission : le profil est enregistré sur le serveur
        const form = document.getElementById('form-profil');
        if (form) {
            form.addEventListener('submit', async function (e) {
                e.preventDefault();
                const donnees = {
                    nom: document.getElementById('profil-nom').value,
                    email: document.getElementById('profil-email').value,
                    telephone: document.getElementById('profil-telephone').value,
                    pays: document.getElementById('profil-pays').value,
                    adresse: document.getElementById('profil-adresse').value,
                    ville: document.getElementById('profil-ville').value
                };

                let msg = document.getElementById('msg-profil');
                if (!msg) {
                    msg = document.createElement('div');
                    msg.id = 'msg-profil';
                    msg.style.marginTop = 'var(--espace-md)';
                    form.appendChild(msg);
                }

                const bouton = form.querySelector('button[type=submit]');
                if (bouton) { bouton.disabled = true; bouton.textContent = 'Enregistrement…'; }
                try {
                    const r = await Api.majProfil(donnees);
                    msg.innerHTML = '<div class="alerte alerte-success"><span>' +
                        (r.message || 'Profil enregistré.') + '</span></div>';
                } catch (err) {
                    msg.innerHTML = '<div class="alerte alerte-danger"><span>' +
                        err.message + '</span></div>';
                } finally {
                    if (bouton) { bouton.disabled = false; bouton.textContent = 'Enregistrer'; }
                }
            });
        }
    });
})();
