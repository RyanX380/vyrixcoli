/* ============================================================
   VyRixcoli — abonnement.js
   Page abonnement transitaire avec paiement via serveur.
   ------------------------------------------------------------
   Le paiement passe par le serveur (routes /api/paiement/*).
   Aucun prestataire (Orange Money, Wave, MTN MoMo…) n'est encore
   branché : tant qu'aucun n'est choisi et que ses clés API ne sont
   pas configurées, le flux reste en mode « démonstration » mais
   emprunte exactement le même chemin que le vrai paiement.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', async function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u || u.role !== 'transitaire') return;

        const prix = CONFIG.PRIX_ABONNEMENT_MENSUEL.toLocaleString('fr-FR') + ' ' + CONFIG.DEVISE;
        const contenu = document.getElementById('contenu-abo');
        if (!contenu) return;

        /* ---------- Bandeau d'état ---------- */
        function bandeau(html, classe) {
            const b = document.createElement('div');
            b.className = 'alerte' + (classe ? ' alerte-' + classe : '');
            b.innerHTML = '<span>' + html + '</span>';
            contenu.appendChild(b);
        }

        /* ---------- État d'abonnement (serveur) ---------- */
        async function chargerStatut() {
            try {
                return await Api.abonnementStatutServeur();
            } catch (e) {
                contenu.textContent = 'Impossible de charger votre abonnement (' + e.message + ').';
                return null;
            }
        }

        function afficherStatut(ab) {
            if (!ab) return;

            /* Bandeau spécifique. */
            if (ab.accesGratuit) {
                bandeau('<strong>Accès gratuit</strong> jusqu\'au <strong>' +
                    (ab.jusquAu || 'nouvel ordre') + '</strong> : aucun paiement ne vous sera demandé ' +
                    'pendant cette période.', 'succes');
            } else if (ab.statut === 'suspendu') {
                bandeau('<strong>Compte suspendu.</strong> Le délai de ' +
                    (CONFIG.DELAI_PAIEMENT_JOURS || 30) + ' jours est écoulé' +
                    (ab.joursRetard ? ' depuis ' + ab.joursRetard + ' jour' + (ab.joursRetard > 1 ? 's' : '') : '') +
                    '. Souscrivez ci-dessous pour réactiver votre compte.', 'danger');
            } else if (ab.statut === 'essai') {
                const reste = ab.joursRestants || 0;
                const pluriel = reste > 1 ? 's' : '';
                if (reste <= (CONFIG.RAPPEL_AVANT_ECHEANCE_JOURS || 7)) {
                    bandeau('<strong>Plus que ' + reste + ' jour' + pluriel + '</strong> pour souscrire ' +
                        'votre abonnement. Passé ce délai, votre compte sera suspendu.', 'warning');
                } else {
                    bandeau('Accès complet gratuit : il vous reste <strong>' + reste + ' jours</strong> ' +
                        'pour souscrire, jusqu\'au <strong>' + ab.fin + '</strong>.', 'info');
                }
            } else if (ab.statut === 'actif') {
                const joursRestants = Math.ceil((new Date(ab.fin) - new Date()) / (1000 * 60 * 60 * 24));
                if (joursRestants <= 3) {
                    bandeau('Votre abonnement expire dans <strong>' + joursRestants + ' jour(s)</strong>. ' +
                        'Pensez à renouveler.', 'warning');
                } else {
                    bandeau('<strong>Abonnement actif</strong> jusqu\'au <strong>' + ab.fin + '</strong>.', 'succes');
                }
            } else {
                bandeau('Statut : <strong>' + Api.libelleStatutAbonnement(ab.statut) + '</strong>. ' +
                    'Souscrivez pour recevoir de nouveaux dossiers.', 'warning');
            }

            /* Carte de statut centrale. */
            const statutEl = document.createElement('div');
            statutEl.className = 'form-card';
            statutEl.style.maxWidth = 'none';
            statutEl.style.textAlign = 'center';
            statutEl.style.marginBottom = 'var(--espace-xl)';
            statutEl.innerHTML =
                '<div class="role-icone" style="margin:0 auto var(--espace-md); ' +
                'background:linear-gradient(135deg,var(--lien),var(--cyan));">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
                'stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/>' +
                '<line x1="3" y1="10" x2="21" y2="10"/></svg></div>' +
                '<h2 style="font-size:1.25rem;">Formule transitaire</h2>' +
                '<p style="font-size:2rem; font-weight:700; color:var(--lien); ' +
                'font-family:Sora,sans-serif;">' + prix + ' ' +
                '<span style="font-size:1rem; font-weight:400; color:var(--gris-clair);">/ mois</span></p>' +
                '<p style="color:var(--gris-clair); margin-bottom:var(--espace-xl);">' +
                'Accès à la plateforme, réception de nouveaux dossiers, messagerie, tableau de bord.</p>';

            if (ab.accesGratuit) {
                statutEl.innerHTML +=
                    '<div class="alerte alerte-success" style="text-align:left;"><span>Accès <strong>gratuit</strong> ' +
                    'jusqu\'au ' + (ab.jusquAu || 'nouvel ordre') + '. Le paiement sera réactivé ensuite.</span></div>';
            } else if (ab.statut === 'actif') {
                statutEl.innerHTML +=
                    '<div class="alerte alerte-success" style="text-align:left;"><span>Abonnement <strong>actif</strong> ' +
                    'du ' + (ab.debut || '—') + ' au ' + (ab.fin || '—') + '</span></div>';
            } else if (ab.statut === 'essai') {
                statutEl.innerHTML +=
                    '<div class="form-note" style="text-align:left;">Période <strong>essai gratuit</strong> : vous ' +
                    'êtes déjà opérationnel comme un abonné, jusqu\'au <strong>' + ab.fin + '</strong>.</div>';
            } else if (ab.statut === 'suspendu' || ab.statut === 'expire') {
                statutEl.innerHTML +=
                    '<div class="alerte alerte-danger" style="text-align:left;"><span>Votre compte est ' +
                    '<strong>' + Api.libelleStatutAbonnement(ab.statut) + '</strong>. ' +
                    'Souscrivez ci-dessous pour réactiver votre compte.</span></div>';
            } else {
                statutEl.innerHTML +=
                    '<div class="alerte alerte-warning" style="text-align:left;"><span>Statut : <strong>' +
                    Api.libelleStatutAbonnement(ab.statut) + '</strong>. Souscrivez pour recevoir de nouveaux dossiers.</span></div>';
            }

            contenu.appendChild(statutEl);
        }

        /* ---------- Formulaire de paiement ---------- */
        function creerFormulairePaiement(prestataires) {
            const form = document.createElement('div');
            form.className = 'form-card';
            form.style.maxWidth = 'none';
            form.style.textAlign = 'left';

            form.innerHTML =
                '<h3 style="font-size:1rem; margin-bottom:var(--espace-md);">' +
                'Payer votre abonnement (' + prix + ')</h3>' +

                '<label style="display:block; margin-bottom:var(--espace-sm);">' +
                '<strong>Prestataire de paiement</strong>' +
                '<select id="abo-mode" class="form-select" style="margin-top:var(--espace-xs);">' +
                prestataires.map(p =>
                    '<option value="' + p.cle + '">' + p.nom + '</option>'
                ).join('') +
                '</select>' +
                '<span class="aide-champ" style="display:block; margin-top:var(--espace-xs);">' +
                'Choisissez le moyen de paiement utilisé sur votre téléphone.</span>' +
                '</label>' +

                '<label style="display:block; margin-bottom:var(--espace-sm); margin-top:var(--espace-md);">' +
                '<strong>Numéro de téléphone</strong>' +
                '<input type="tel" id="abo-telephone" class="form-input" placeholder="Ex: 01 23 45 67 89" ' +
                'required>' +
                '<span class="aide-champ" style="display:block; margin-top:var(--espace-xs);">' +
                'Le numéro sur lequel vous recevrez la demande de paiement.</span>' +
                '</label>' +

                '<button type="button" id="abo-bouton-payer" class="btn btn-primary" ' +
                'style="margin-top:var(--espace-lg); width:100%;">' +
                'Payer maintenant' +
                '</button>';

            contenu.appendChild(form);

            document.getElementById('abo-bouton-payer').addEventListener('click', async function () {
                const mode = document.getElementById('abo-mode').value;
                const telephone = document.getElementById('abo-telephone').value.trim();

                if (!mode || !telephone) {
                    alert('Veuillez choisir un prestataire et indiquer votre numéro de téléphone.');
                    return;
                }

                const btn = document.getElementById('abo-bouton-payer');
                btn.disabled = true;
                btn.textContent = 'Paiement en cours…';

                try {
                    const r = await Api.paiementInitier({
                        montant: CONFIG.PRIX_ABONNEMENT_MENSUEL,
                        devise: CONFIG.DEVISE,
                        mode: mode,
                        telephone: telephone
                    });

                    if (!r || !r.ok) {
                        throw new Error(r && r.erreur ? r.erreur : 'Paiement refusé.');
                    }

                    afficherEcranConfirmation(r);
                } catch (e) {
                    btn.disabled = false;
                    btn.textContent = 'Payer maintenant';
                    alert('Impossible d\'initier le paiement : ' + e.message);
                }
            });
        }

        /* ---------- Écran de confirmation (démo) ---------- */
        function afficherEcranConfirmation(p) {
            contenu.innerHTML = '';

            /* On réaffiche le statut en haut. */
            Api.abonnementStatutServeur().then(afficherStatut);

            const confirmation = document.createElement('div');
            confirmation.className = 'form-card';
            confirmation.style.maxWidth = 'none';
            confirmation.style.textAlign = 'center';
            confirmation.innerHTML =
                '<h3 style="font-size:1rem;">Confirmer le paiement</h3>' +
                '<p style="color:var(--gris-clair); margin-bottom:var(--espace-md);">' +
                'Un paiement de <strong>' + p.montant.toLocaleString('fr-FR') + ' ' + p.devise + '</strong> ' +
                'a été initié vers <strong>' + p.prestataire + '</strong> au numéro ' +
                '<strong>' + (p.telephone || '') + '</strong>.</p>' +
                '<p style="color:var(--gris-clair); font-size:.9rem; margin-bottom:var(--espace-lg);">' +
                'Ouvrez votre application de paiement mobile, validez la demande, ' +
                'puis cliquez ci-dessous pour confirmer.</p>' +

                '<button type="button" id="abo-bouton-confirmer" class="btn btn-primary" ' +
                'style="width:100%;">' +
                'J\'ai payé, activer mon abonnement' +
                '</button>' +

                '<button type="button" id="abo-bouton-annuler" class="btn btn-secondary" ' +
                'style="width:100%; margin-top:var(--espace-sm);">' +
                'Annuler et revenir' +
                '</button>';

            contenu.appendChild(confirmation);

            document.getElementById('abo-bouton-confirmer').addEventListener('click', async function () {
                const btn = document.getElementById('abo-bouton-confirmer');
                btn.disabled = true;
                btn.textContent = 'Vérification en cours…';

                try {
                    const r = await Api.paiementConfirmer(p.id);
                    if (!r || !r.ok) {
                        throw new Error(r && r.erreur ? r.erreur : 'Paiement non confirmé.');
                    }
                    bandeau('<strong>Paiement confirmé !</strong> Votre abonnement est actif.', 'succes');
                    setTimeout(() => location.reload(), 1500);
                } catch (e) {
                    btn.disabled = false;
                    btn.textContent = 'J\'ai payé, activer mon abonnement';
                    alert('Impossible de confirmer le paiement : ' + e.message);
                }
            });

            document.getElementById('abo-bouton-annuler').addEventListener('click', function () {
                contenu.innerHTML = '';
                initialiser();
            });
        }

        /* ---------- Historique des paiements ---------- */
        async function afficherHistorique() {
            let paiements;
            try {
                paiements = await Api.paiementHistorique();
            } catch (e) {
                return; /* l'historique est optionnel */
            }
            if (!paiements || paiements.length === 0) return;

            const hist = document.createElement('div');
            hist.className = 'form-card';
            hist.style.maxWidth = 'none';
            hist.style.marginTop = 'var(--espace-lg)';
            hist.innerHTML =
                '<h3 style="font-size:1rem;">Historique des paiements</h3>' +
                '<table class="tableau"><thead><tr>' +
                '<th>Date</th><th>Montant</th><th>Mode</th><th>Statut</th></tr></thead>' +
                '<tbody>' +
                paiements.map(p =>
                    '<tr><td>' + p.cree_le.slice(0, 10) + '</td>' +
                    '<td>' + p.montant.toLocaleString('fr-FR') + ' ' + p.devise + '</td>' +
                    '<td>' + (p.mode || '—') + '</td>' +
                    '<td>' + (p.statut || '—') + '</td></tr>'
                ).join('') +
                '</tbody></table></div>';

            contenu.appendChild(hist);
        }

        /* ---------- Offres provisoires ----------
           Affichées telles quelles en attendant les tarifs définitifs.
           Aucun bouton de paiement : ce n'est pas encore actif. */
        function afficherOffres(ab) {
            const offres = CONFIG.OFFRES_ABONNEMENT || [];
            if (!offres.length) return;

            const bloc = document.createElement('div');
            bloc.style.cssText = 'margin-bottom:var(--espace-xl);';
            bloc.innerHTML =
                '<p style="text-align:center; color:var(--gris-clair); font-size:.9rem; margin-bottom:var(--espace-md);">' +
                    'Offres provisoires, à confirmer - aucun paiement n\'est demandé pour l\'instant.' +
                '</p>' +
                '<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:var(--espace-md);">' +
                offres.map(function (o) {
                    const actuelle = ab && o.prix !== null &&
                        Number(o.prix) === (CONFIG.PRIX_ABONNEMENT_MENSUEL || 0);
                    return '<div class="form-card" style="max-width:none; margin:0; text-align:left;' +
                            (actuelle ? ' border:2px solid var(--lien);' : '') + '">' +
                        '<h3 style="font-size:1rem; margin-top:0;">' + o.nom +
                            (actuelle ? ' <span class="badge transit">actuelle</span>' : '') + '</h3>' +
                        '<p style="font-size:1.35rem; font-weight:700; color:var(--lien); margin:0 0 var(--espace-sm);">' +
                            (o.prix === null
                                ? 'Sur devis'
                                : (o.prix === 0 ? 'Gratuit' : Number(o.prix).toLocaleString('fr-FR') + ' ' + CONFIG.DEVISE)) +
                            '<span style="font-size:.8rem; font-weight:400; color:var(--gris-clair);"> ' + o.periode + '</span></p>' +
                        '<ul style="margin:0; padding-left:1.1rem; font-size:.85rem; color:var(--texte);">' +
                            (o.avantages || []).map(function (a) { return '<li>' + a + '</li>'; }).join('') +
                        '</ul>' +
                    '</div>';
                }).join('') +
                '</div>';
            contenu.appendChild(bloc);
        }

        /* ---------- Initialisation ---------- */
        async function initialiser() {
            contenu.innerHTML = '';

            const ab = await chargerStatut();
            if (!ab) return;
            afficherStatut(ab);
            afficherOffres(ab);

            /* Paiement laissé de côté : accès libre pendant la période
               décidée par le serveur (voir ACCES_GRATUIT_JUSQU_AU). */
            if (ab.accesGratuit) {
                const note = document.createElement('div');
                note.className = 'alerte alerte-info';
                note.innerHTML = '<span>Aucun paiement n\'est demandé pendant la période d\'accès gratuit. ' +
                    'Le formulaire reviendra une fois le prestataire de paiement branché.</span>';
                contenu.appendChild(note);
                await afficherHistorique();
                return;
            }

            if (ab.statut === 'actif') {
                /* Déjà abonné : proposer le renouvellement. */
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn btn-primary';
                btn.textContent = 'Renouveler mon abonnement (' + prix + ')';
                btn.style.marginTop = 'var(--espace-lg)';
                btn.style.width = '100%';
                btn.addEventListener('click', function () {
                    contenu.innerHTML = '';
                    afficherStatut(ab);
                    const titre = document.createElement('h3');
                    titre.style.fontSize = '1rem';
                    titre.textContent = 'Souscrire un nouvel abonnement mensuel';
                    contenu.appendChild(titre);
                    initialiserChoix();
                });
                contenu.appendChild(btn);
                await afficherHistorique();
                return;
            }

            /* Pas encore abonné : afficher le formulaire. */
            const titre = document.createElement('h3');
            titre.style.fontSize = '1rem';
            titre.textContent = 'Souscrire un abonnement mensuel';
            contenu.appendChild(titre);

            try {
                const prestataires = await Api.paiementPrestataires();
                if (!prestataires || prestataires.length === 0) {
                    contenu.innerHTML +=
                        '<div class="alerte alerte-warning"><span>Aucun prestataire de paiement ' +
                        'n\'est encore configuré. Contactez l\'administrateur du site.</span></div>';
                    return;
                }
                creerFormulairePaiement(prestataires);
            } catch (e) {
                contenu.innerHTML +=
                    '<div class="alerte alerte-danger"><span>Impossible de charger les prestataires ' +
                    'de paiement (' + e.message + ').</span></div>';
            }

            await afficherHistorique();
        }

        initialiser();
    });
})();
