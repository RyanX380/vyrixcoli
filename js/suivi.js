/* ============================================================
   VyRixcoli — suivi.js
   ------------------------------------------------------------
   Page « Suivre un colis » — l'utilisateur ne saisit AUCUN
   numéro, seulement : date de commande, pays d'expédition,
   pays de destination.

   Deux régimes, choisis selon le visiteur :
   - VISITEUR (ou compte sans dossier) : estimation publique —
     le serveur calcule la fenêtre de livraison, le mode de
     transport est DÉDUIT du trajet et affiché. Badge « estimation
     indicative » : on ne fait pas croire à un vrai suivi.
   - COMPTE AVEC DOSSIERS : recherche dans SES dossiers → liste
     cliquable → vrai suivi : statut réel, chrono fondé sur la
     fin prévue calculée par le serveur, retard affiché tel quel.

   Règle absolue : le chrono ne déclare jamais « livré ». C'est
   le statut du dossier qui le dit, jamais l'expiration d'un
   compte à rebours (l'ancien code marquait « Livré » quand son
   timer local arrivait à zéro — c'était faux).
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {

        /* ---------- Utilitaires d'affichage ---------- */
        function set(id, texte) {
            const el = document.getElementById(id);
            if (el) el.textContent = texte;
        }
        function badge(id, texte, classe) {
            const el = document.getElementById(id);
            if (el) { el.textContent = texte; el.className = 'badge ' + classe; }
        }
        function montrer(id, oui) {
            const el = document.getElementById(id);
            if (el) el.style.display = oui ? '' : 'none';
        }
        function echapperHtml(v) {
            return String(v === null || v === undefined ? '' : v)
                .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        }

        function frDate(s) {
            /* La date peut arriver avec une heure (« 2026-12-25T07:15:08 ») :
               on ne garde que le jour, sinon Date.parse échoue. */
            const t = Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z');
            if (isNaN(t)) return '—';
            return new Date(t).toLocaleDateString('fr-FR', {
                timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric'
            });
        }
        function aujourdhui() { return new Date().toISOString().slice(0, 10); }

        function libelleMode(m) {
            return { maritime: 'Maritime (bateau)', aerien: 'Aérien (avion)',
                     routier: 'Routier (camion)' }[m] || m;
        }
        function libelleStatut(s) {
            return {
                brouillon: 'Brouillon', envoye: 'Expédié', recu: 'Reçu',
                verification: 'En vérification', accepte: 'Accepté',
                dedouanement: 'En dédouanement', livraison: 'En livraison',
                livre: 'Livré', refuse: 'Refusé', annule: 'Annulé',
                transit: 'En transit', douane: 'En douane'
            }[s] || s;
        }
        function classeStatut(s) {
            return {
                livre: 'livre', transit: 'transit', douane: 'port',
                dedouanement: 'port', verification: 'transit',
                accepte: 'transit', dedouane: 'transit', livraison: 'transit',
                recu: 'transit', envoye: 'transit',
                refuse: 'port', annule: 'brouillon', brouillon: 'brouillon'
            }[s] || 'brouillon';
        }

        /* ---------- Globe ---------- */
        const canvas = document.getElementById('globe');
        let globeOk = false;
        if (canvas && window.Globe) {
            try { globeOk = Globe.init(canvas); } catch (e) { globeOk = false; }
        }
        if (!globeOk) {
            const wrap = document.querySelector('.globe-wrap');
            if (wrap) wrap.classList.add('globe-indisponible');
        }
        const btnRecentrer = document.getElementById('globe-recentrer');
        if (btnRecentrer && globeOk) {
            btnRecentrer.addEventListener('click', function () { Globe.recentrer(); });
        }

        /* Dessine le trajet : pays d'origine → destination (ville si
           connue, sinon pays). En mer, on suit les points de
           passage de la zone d'origine — la même route que celle
           que le serveur a chronométrée. */
        function dessinerTrajet(codeOrigine, destination, mode, villeDestination) {
            if (!globeOk) return;
            const o = (CONFIG.PAYS || {})[String(codeOrigine || '').toUpperCase()];
            if (!o || o.lat === null || !destination || destination.lat === null ||
                destination.lat === undefined) {
                Globe.reinitialiser();
                return;
            }
            let etapes = null;
            if (mode === 'maritime') {
                const table = (CONFIG.PASSAGES_MARITIME || {})[o.zone];
                if (table && table.length) {
                    etapes = table.map(p => ({ lat: p[0], lon: p[1] }));
                } else if (villeDestination && CONFIG.ETAPES_MARITIMES[villeDestination]) {
                    etapes = CONFIG.ETAPES_MARITIMES[villeDestination]
                        .map(p => ({ lat: p[0], lon: p[1] }));
                }
            }
            Globe.afficherTrajet({
                origine: { nom: o.nom, lat: o.lat, lon: o.lon },
                destination: destination,
                etapes: etapes,
                mode: mode
            });
        }

        /* ---------- Frise ---------- */
        function majFrise(etape) {
            document.querySelectorAll('[data-etape]').forEach(el => {
                const num = parseInt(el.textContent, 10);
                el.classList.toggle('done', num < etape);
                el.classList.toggle('active', num === etape);
            });
        }
        /* Étape de la frise (1..5) correspondant au statut réel. */
        function etapeStatut(s) {
            switch (s) {
                case 'brouillon': return 1;
                case 'envoye':
                case 'recu': return 2;
                case 'verification':
                case 'accepte': return 3;
                case 'dedouanement':
                case 'refuse':
                case 'annule': return 4;
                case 'livraison': return 5;
                case 'livre': return 6;   // tout est fait
                default: return 1;
            }
        }

        /* ---------- Chrono : décompte vers une DATE, pas un compteur ----------
           La cible est la fin prévue (calculée par le serveur). On
           recalcule le reste à chaque tic : rechargement de la page,
           onglet en arrière-plan, retour plus tard — le chrono est
           toujours juste. Et il ne déclare jamais « livré ». */
        let intervalId = null;
        let statutCourant = null;

        function retardEstime(dateFin) {
            if (!dateFin) return 0;
            const cible = Date.parse(String(dateFin).slice(0, 10) + 'T23:59:59Z');
            if (isNaN(cible)) return 0;
            return Date.now() > cible
                ? Math.ceil((Date.now() - cible) / 86400000) : 0;
        }

        function demarrerCompte(dateDebut, dateFin, gele) {
            if (intervalId) { clearInterval(intervalId); intervalId = null; }
            const el = document.getElementById('timer-page');
            if (!el) return;
            el.style.color = '';
            if (gele) {
                el.textContent = 'Livré';
                if (window.Globe && Globe.afficherProgression) Globe.afficherProgression(1);
                return;
            }
            if (!dateFin) { el.textContent = '—'; return; }
            const cible = Date.parse(String(dateFin).slice(0, 10) + 'T23:59:59Z');
            if (isNaN(cible)) { el.textContent = '—'; return; }

            /* Le globe suit le chrono : la fraction du trajet déjà
               parcourue est le temps écoulé entre le début et la fin
               estimés (dates calculées à la création du dossier). */
            const depart = dateDebut ? Date.parse(String(dateDebut).slice(0, 10) + 'T00:00:00Z') : NaN;
            function synchroniserGlobe() {
                if (!window.Globe || !Globe.afficherProgression) return;
                if (isNaN(depart) || cible <= depart) return;
                Globe.afficherProgression((Date.now() - depart) / (cible - depart));
            }

            function tick() {
                synchroniserGlobe();
                const reste = cible - Date.now();
                if (reste <= 0) {
                    const jours = Math.ceil(-reste / 86400000);
                    el.textContent = statutCourant === null
                        ? 'Délai estimé dépassé (+' + jours + ' j)'
                        : 'Retard estimé : +' + jours + ' j';
                    el.style.color = '#FF8A8A';
                    clearInterval(intervalId);
                    intervalId = null;
                    return;
                }
                const j = Math.floor(reste / 86400000);
                const h = Math.floor((reste % 86400000) / 3600000);
                const m = Math.floor((reste % 3600000) / 60000);
                const s = Math.floor((reste % 60000) / 1000);
                el.textContent = j + 'j ' + String(h).padStart(2, '0') + 'h ' +
                    String(m).padStart(2, '0') + 'm ' + String(s).padStart(2, '0') + 's';
            }
            tick();
            intervalId = setInterval(tick, 1000);
        }

        /* ---------- Annonce lecteur d'écran ---------- */
        function annoncer(texte) {
            const el = document.getElementById('suivi-annonce');
            if (el) el.textContent = texte;
        }

        /* ---------- Erreurs ---------- */
        const champErreur = document.getElementById('suivi-erreur');
        function afficherErreur(msg) {
            if (!champErreur) return;
            champErreur.textContent = msg;
            champErreur.style.display = 'block';
        }
        function effacerErreur() {
            if (!champErreur) return;
            champErreur.style.display = 'none';
            champErreur.textContent = '';
        }

        /* ---------- Régime de la page ---------- */
        const utilisateur = (typeof Auth !== 'undefined' && Auth.utilisateurCourant)
            ? Auth.utilisateurCourant() : null;
        let avecDossiers = false;
        if (utilisateur && typeof Api !== 'undefined' && Api.listerDossiers) {
            try {
                avecDossiers = (Api.listerDossiers(utilisateur.role, utilisateur.id) || []).length > 0;
            } catch (e) { avecDossiers = false; }
        }
        const aide = document.getElementById('suivi-aide');
        if (aide && avecDossiers) {
            aide.textContent = 'Recherche dans vos dossiers : date de commande, pays d’expédition, pays de destination.';
        }
        /* Le visiteur obtient une estimation de délai ; le titulaire
           d'un compte recherche dans ses dossiers. */
        const LIBELLE_BOUTON = avecDossiers ? 'Rechercher' : 'Estimer le délai';

        /* ---------- Soumission ---------- */
        const form = document.getElementById('form-suivi-page');
        const champDate = document.getElementById('suivi-date');
        if (champDate) champDate.max = aujourdhui();
        if (form) {
            const b = form.querySelector('button[type=submit]');
            if (b) b.textContent = LIBELLE_BOUTON;
        }

        if (form) {
            form.addEventListener('submit', async function (e) {
                e.preventDefault();
                const date = document.getElementById('suivi-date').value;
                const origine = document.getElementById('suivi-origine').value;
                const destination = document.getElementById('suivi-destination').value;

                if (!date) return afficherErreur('Indiquez la date de commande.');
                if (date > aujourdhui()) {
                    return afficherErreur('La date de commande ne peut pas être dans le futur.');
                }
                if (!origine) return afficherErreur('Choisissez le pays d’expédition.');
                if (!destination) return afficherErreur('Choisissez le pays de destination.');
                effacerErreur();

                const bouton = form.querySelector('button[type=submit]');
                if (bouton) { bouton.disabled = true; bouton.textContent = 'Recherche…'; }
                try {
                    if (avecDossiers) {
                        const liste = await Api.rechercherSuivi(date, origine, destination);
                        afficherListe(liste);
                    } else {
                        const est = await Api.estimerArrivee(date, origine, destination);
                        if (!est) throw new Error('Estimation indisponible.');
                        afficherEstimation(est);
                    }
                } catch (err) {
                    afficherErreur(err.message || 'Impossible de calculer le suivi.');
                } finally {
                    if (bouton) { bouton.disabled = false; bouton.textContent = LIBELLE_BOUTON; }
                }
            });
        }

        /* ============================================================
           ESTIMATION (visiteur)
           ============================================================ */
        function afficherEstimation(e) {
            statutCourant = null;
            if (intervalId) { clearInterval(intervalId); intervalId = null; }
            montrer('ligne-numero', false);
            montrer('ligne-statut', false);
            montrer('suivi-resultats', false);
            montrer('suivi-resume', true);
            /* Visiteur : une estimation de délai, rien de plus. Pas de
               statut simulé, pas de compte à rebours, pas de frise de
               suivi : une date et deux pays ne localisent pas un colis. */
            montrer('tracking-result-page', false);

            set('resume-trajet', e.origineNom + ' → ' + e.destinationNom);
            set('resume-mode', libelleMode(e.mode) +
                (e.modeDeduit ? ' — déduit du trajet' : ''));
            set('resume-contenu', 'Commande du ' + frDate(e.dateCommande));
            set('resume-estimation', 'entre le ' + frDate(e.dateDebut) +
                ' et le ' + frDate(e.dateFin));
            montrer('resume-arrivee', false);

            dessinerTrajet(e.origine, (CONFIG.PAYS || {})[e.destination], e.mode, null);

            const zone = document.getElementById('suivi-resume');
            if (zone) zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            annoncer('Estimation : ' + e.origineNom + ' vers ' + e.destinationNom +
                ', ' + libelleMode(e.mode).toLowerCase() +
                '. Livraison entre le ' + frDate(e.dateDebut) + ' et le ' + frDate(e.dateFin) +
                '. Mode de transport déduit, estimation indicative.');
        }

        /* ============================================================
           RECHERCHE (compte avec dossiers) : liste cliquable
           ============================================================ */
        function dateDeRef(d) {
            const colis = d.colis || {};
            if (colis.dateCommande) return String(colis.dateCommande);
            return String(d.creeLe || '').slice(0, 10);
        }

        function afficherListe(liste) {
            statutCourant = null;
            if (intervalId) { clearInterval(intervalId); intervalId = null; }
            const zone = document.getElementById('suivi-resultats');
            montrer('suivi-resume', false);
            montrer('tracking-result-page', false);

            if (!liste.length) {
                if (zone) { zone.textContent = ''; zone.style.display = 'none'; }
                afficherErreur('Aucun dossier ne correspond à ces informations. ' +
                    'Vérifiez la date de commande et les deux pays.');
                return;
            }
            effacerErreur();
            if (!zone) return;
            zone.textContent = '';

            const titre = document.createElement('p');
            titre.className = 'suivi-form-aide';
            titre.style.margin = '0 0 var(--espace-sm)';
            titre.textContent = liste.length === 1
                ? '1 dossier trouvé — cliquez dessus pour le suivre :'
                : liste.length + ' dossiers trouvés — choisissez le bon :';
            zone.appendChild(titre);

            liste.forEach(function (d) {
                const colis = d.colis || {};
                const o = (CONFIG.PAYS || {})[String(colis.paysOrigine || '').toUpperCase()];
                const dd = (CONFIG.PAYS || {})[String(colis.paysDestination || '').toUpperCase()];

                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'btn btn-secondary';
                b.style.cssText = 'display:flex; flex-direction:column; align-items:flex-start;' +
                    ' gap:.2rem; width:100%; text-align:left; margin-bottom:var(--espace-sm);';

                const l1 = document.createElement('strong');
                l1.textContent = d.numero + ' — ' + (o ? o.nom : '…') + ' → ' + (dd ? dd.nom : '…');
                const l2 = document.createElement('span');
                l2.style.fontSize = '.85rem';
                l2.style.opacity = '.8';
                l2.textContent = libelleStatut(d.statut) +
                    ' · commande du ' + frDate(dateDeRef(d)) +
                    (d.estimation && d.estimation.fin
                        ? ' · livraison avant le ' + frDate(d.estimation.fin)
                        : ' · sans estimation');

                b.appendChild(l1);
                b.appendChild(l2);
                b.addEventListener('click', function () { afficherDossier(d); });
                zone.appendChild(b);
            });
            zone.style.display = 'block';
            annoncer(liste.length + ' dossier(s) trouvé(s). Choisissez le bon.');
        }

        /* ============================================================
           VRAI SUIVI d'un dossier
           ============================================================ */
        function afficherDossier(d) {
            const colis = d.colis || {};
            const coord = d.coordonnees || {};
            statutCourant = d.statut;
            const livre = d.statut === 'livre';

            montrer('suivi-resultats', false);
            montrer('ligne-numero', true);
            montrer('ligne-statut', true);
            montrer('suivi-resume', true);
            montrer('tracking-result-page', true);

            const paysOrig = (CONFIG.PAYS || {})[String(colis.paysOrigine || '').toUpperCase()];
            const villeDest = (CONFIG.VILLES || {})[coord.ville] || null;
            const paysDest = (CONFIG.PAYS || {})[String(colis.paysDestination || '').toUpperCase()];
            const pointDest = villeDest || paysDest || null;

            set('resume-numero', d.numero);
            set('resume-trajet', (paysOrig ? paysOrig.nom : '…') + ' → ' +
                (pointDest ? pointDest.nom : '…'));
            set('resume-mode', colis.modeTransport ? libelleMode(colis.modeTransport) : '—');
            set('resume-contenu', colis.description || '—');
            set('resume-estimation', d.datePrevueFin
                ? 'avant le ' + frDate(d.datePrevueFin) : '—');
            badge('statut-badge', libelleStatut(d.statut), classeStatut(d.statut));
            badge('statut-badge-carte', libelleStatut(d.statut), classeStatut(d.statut));
            montrer('resume-arrivee', livre);
            majFrise(etapeStatut(d.statut));

            /* Retard affiché tel quel : jamais reculé, jamais caché. */
            const retard = livre ? 0 : retardEstime(d.datePrevueFin);
            if (retard > 0) {
                const el = document.getElementById('statut-badge-carte');
                if (el) el.textContent = libelleStatut(d.statut) + ' — retard ~' + retard + ' j';
            }

            dessinerTrajet(colis.paysOrigine, pointDest, colis.modeTransport, coord.ville);

            if (livre) {
                demarrerCompte(null, null, true);
                if (globeOk && pointDest) Globe.afficherArrivee(pointDest, { immediat: true });
            } else {
                demarrerCompte(d.datePrevueDebut, d.datePrevueFin, false);
            }

            /* Réponse automatique « où est mon colis ? » : la dernière
               annonce publiée pour le port de destination du dossier. */
            (async function annonceDuPort() {
                const zoneAnnonce = document.getElementById('annonces-dossier');
                if (!zoneAnnonce || !Api.listerAnnonces) return;
                zoneAnnonce.innerHTML = '';
                try {
                    const annonces = await Api.listerAnnonces(colis.paysDestination);
                    if (!annonces.length) return;
                    const a = annonces[0];
                    zoneAnnonce.innerHTML = '<div class="alerte alerte-info"><span>' +
                        '<strong>Info port de destination :</strong> ' + echapperHtml(a.message) +
                        ' <span style="opacity:.8;">(' + echapperHtml(a.societe) + ')</span></span></div>';
                } catch (e) { /* informatif */ }
            })();

            const zone = document.getElementById('tracking-result-page');
            if (zone) zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            annoncer('Colis ' + d.numero + ' : ' + libelleStatut(d.statut).toLowerCase() +
                (d.datePrevueFin && !livre
                    ? ', livraison avant le ' + frDate(d.datePrevueFin) +
                      (retard > 0 ? ', retard estimé de ' + retard + ' jours' : '')
                    : '') + '.');
        }

        /* Annonces des compagnies maritimes (arrivée, incident,
           conteneur disponible) : publiées depuis l'administration. */
        (async function chargerAnnoncesMaritimes() {
            const zone = document.getElementById('annonces-maritimes');
            if (!zone || !Api.listerAnnonces) return;
            const echapper = echapperHtml;
            const LIBELLES = { arrivee: 'Arrivée', incident: 'Incident', disponibilite: 'Conteneur disponible' };
            try {
                const liste = await Api.listerAnnonces();
                if (!liste.length) return;
                const section = document.getElementById('annonces-maritimes-section');
                if (section) section.style.display = '';
                zone.innerHTML = liste.slice(0, 5).map(a =>
                    '<div style="padding:var(--espace-md); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<strong>' + echapper(a.societe) + '</strong>' +
                        '<span class="badge transit" style="margin-left:var(--espace-sm);">' +
                            echapper(LIBELLES[a.type] || a.type) + '</span>' +
                        (a.dateAnnonce ? ' <span style="font-size:.85rem; color:var(--gris-clair);">' +
                            echapper(a.dateAnnonce) + '</span>' : '') +
                        '<div style="font-size:.9rem; margin-top:4px;">' + echapper(a.message) + '</div>' +
                    '</div>').join('');
            } catch (e) { /* bloc informatif : une erreur ne bloque pas la page */ }
        })();

        /* Annuaire des sociétés maritimes (lignes, escales, contact) et
           calendrier des prochaines escales des navires. */
        (async function chargerMaritimesPubliques() {
            const zone = document.getElementById('maritimes-publiques');
            const zoneEscales = document.getElementById('escales-publiques');
            if (!zone || !Api.listerMaritimes) return;
            try {
                const resultats = await Promise.all([
                    Api.listerMaritimes(),
                    Api.listerEscales ? Api.listerEscales() : []
                ]);
                const liste = resultats[0];
                const escales = resultats[1];
                if (!liste.length && !escales.length) return;

                const section = document.getElementById('maritimes-section');
                if (section) section.style.display = '';

                zone.innerHTML = liste.map(function (s) {
                    return '<div style="padding:var(--espace-md); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm);">' +
                        '<strong>' + echapperHtml(s.nom) + '</strong>' +
                        (s.lignes ? '<div style="font-size:.9rem;">Lignes : ' + echapperHtml(s.lignes) + '</div>' : '') +
                        (s.escales ? '<div style="font-size:.9rem;">Escales : ' + echapperHtml(s.escales) + '</div>' : '') +
                        (s.contact ? '<div style="font-size:.85rem; color:var(--gris-clair);">Contact : ' + echapperHtml(s.contact) + '</div>' : '') +
                    '</div>';
                }).join('');

                if (zoneEscales) {
                    zoneEscales.innerHTML = escales.length
                        ? '<h3 style="font-size:1rem; margin:0 0 var(--espace-sm);">Prochaines escales</h3>' +
                          escales.slice(0, 6).map(function (e) {
                              return '<div style="display:flex; justify-content:space-between; gap:var(--espace-sm); padding:var(--espace-sm); border:1px solid var(--bordure); border-radius:var(--rayon-md); margin-bottom:var(--espace-sm); font-size:.9rem;">' +
                                  '<span><strong>' + echapperHtml(e.navire || e.societe) + '</strong>' +
                                      (e.port ? ' · ' + echapperHtml(e.port) : '') + '</span>' +
                                  '<span style="color:var(--gris-clair);">' +
                                      (e.arrivee ? 'Arrivée ' + echapperHtml(e.arrivee) : '') +
                                      (e.depart ? ' → ' + echapperHtml(e.depart) : '') + '</span>' +
                              '</div>';
                          }).join('')
                        : '';
                }
            } catch (e) { /* bloc informatif */ }
        })();

        /* Lien direct depuis un dossier (?dossier=…) : afficher tout de
           suite le trajet estimé (globe + chrono), sans recherche. */
        const idDossier = new URLSearchParams(location.search).get('dossier');
        if (idDossier && utilisateur) {
            const d = Api.dossierParId(idDossier);
            if (d) afficherDossier(d);
        }
    });
})();
