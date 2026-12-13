/* ============================================================
   VyRixcoli — suivi.js
   Pont entre le suivi de colis et le globe 3D.
   Ne modifie pas la logique de compte à rebours existante
   (celle-ci reste dans script.js pour la page d'accueil) :
   ici on gère la page Suivre un colis et les appels au Globe.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {

        /* ---------- Normalisation du numéro saisi ---------- */
        // Ignore la casse, les tirets et les espaces superflus : vxk2026001 = VXK-2026-001
        function normaliser(num) {
            return String(num || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        }
        function cleDemo(num) { return normaliser(num); }

        /* ---------- Recherche du colis de démo ---------- */
        function trouverColis(numSaisi) {
            const cle = cleDemo(numSaisi);
            const liste = CONFIG.COLIS_DEMO || [];
            for (const c of liste) {
                if (normaliser(c.numero) === cle) return c;
            }
            return null;
        }

        function ville(nom) {
            return CONFIG.VILLES[nom] || null;
        }

        function etapesPour(colis) {
            if (colis.mode === 'maritime' && CONFIG.ETAPES_MARITIMES[colis.destination]) {
                return CONFIG.ETAPES_MARITIMES[colis.destination].map(e => ({ lat: e[0], lon: e[1] }));
            }
            return null; // aérien et routier : grand cercle direct
        }

        function libelleMode(m) {
            return { maritime: 'Maritime (bateau)', aerien: 'Aérien (avion)', routier: 'Routier (camion)' }[m] || m;
        }

        /* ---------- Initialisation du globe ---------- */
        const canvas = document.getElementById('globe');
        let globeOk = false;
        if (canvas && window.Globe) {
            try {
                globeOk = Globe.init(canvas);
            } catch (e) {
                globeOk = false;
            }
        }
        if (!globeOk) {
            // Repli : on masque le canvas, le reste de la page fonctionne
            const wrap = document.querySelector('.globe-wrap');
            if (wrap) wrap.classList.add('globe-indisponible');
        }

        /* ---------- Bouton Recentrer ---------- */
        const btnRecentrer = document.getElementById('globe-recentrer');
        if (btnRecentrer && globeOk) {
            btnRecentrer.addEventListener('click', function () { Globe.recentrer(); });
        }

        /* ---------- État de la page ---------- */
        let colisCourant = null;
        let chrono = { j: 0, h: 0, m: 0, s: 0 };
        let intervalId = null;
        let testTimer = null;

        /* ---------- Affichage d'un colis ---------- */
        function afficherColis(colis, immediat) {
            colisCourant = colis;
            const orig = ville(colis.origine);
            const dest = ville(colis.destination);
            if (!orig || !dest) return;

            // Résumé texte
            document.getElementById('resume-trajet').textContent = orig.nom + ' → ' + dest.nom;
            document.getElementById('resume-mode').textContent = libelleMode(colis.mode);
            document.getElementById('resume-contenu').textContent = colis.description || '—';
            document.getElementById('suivi-resume').style.display = 'block';

            // Carte
            document.getElementById('tracking-result-page').style.display = 'block';

            // Statut : arrived or not
            const dejaArrive = colis.statut === 'livre';
            const badge = document.getElementById('statut-badge-carte');
            const resumeArrivee = document.getElementById('resume-arrivee');

            if (dejaArrive) {
                badge.textContent = 'Livré';
                badge.className = 'badge livre';
                resumeArrivee.style.display = 'block';
                majFrise(5);
                // Globe : état arrivé immédiat, sans transition
                if (globeOk) Globe.afficherArrivee(dest, { immediat: true });
                annoncer('Colis ' + colis.numero + ' arrivé à destination (' + dest.nom + ').');
                // Chrono à zéro
                chrono = { j: 0, h: 0, m: 0, s: 0 };
                majTimer();
                demarrerLoopChrono(true);
            } else {
                badge.textContent = libelleStatut(colis.statut);
                badge.className = 'badge ' + (classeStatut(colis.statut));
                resumeArrivee.style.display = 'none';
                // Globe : trajet en cours
                if (globeOk) Globe.afficherTrajet({ origine: orig, destination: dest, etapes: etapesPour(colis), mode: colis.mode });
                annoncer('Colis ' + colis.numero + ' de ' + orig.nom + ' vers ' + dest.nom + ', ' + libelleStatut(colis.statut).toLowerCase() + '.');
                majFrise(colis.statut === 'douane' ? 4 : 3);
                // Chrono
                chrono = { j: colis.delaiJours || 0, h: colis.delaiHeures || 0, m: 30, s: 0 };
                majTimer();
                demarrerLoopChrono(false);
                lancerTestArrivee();
            }
        }

        function libelleStatut(s) {
            return { brouillon: 'Brouillon', envoye: 'Envoyé', recu: 'Reçu', verification: 'En vérification',
                     dedouanement: 'En dédouanement', dedouane: 'Dédouané', livraison: 'En livraison',
                     livre: 'Livré', transit: 'En transit', douane: 'En douane' }[s] || s;
        }
        function classeStatut(s) {
            return { livre: 'livre', transit: 'transit', douane: 'port', dedouanement: 'port',
                     verification: 'transit', dedouane: 'transit', livraison: 'transit' }[s] || 'brouillon';
        }
        function majFrise(etape) {
            document.querySelectorAll('[data-etape]').forEach(el => {
                const num = parseInt(el.textContent, 10);
                el.classList.toggle('done', num < etape);
                el.classList.toggle('active', num === etape);
            });
        }

        /* ---------- Compte à rebours (inchangé en logique) ---------- */
        function majTimer() {
            const el = document.getElementById('timer-page');
            if (!el) return;
            el.textContent = chrono.j + 'j ' +
                String(chrono.h).padStart(2, '0') + 'h ' +
                String(chrono.m).padStart(2, '0') + 'm ' +
                String(chrono.s).padStart(2, '0') + 's';
        }

        function demarrerLoopChrono(gele) {
            if (intervalId) clearInterval(intervalId);
            if (gele) return; // colis arrivé : chrono figé à zéro
            intervalId = setInterval(function () {
                chrono.s--;
                if (chrono.s < 0) { chrono.s = 59; chrono.m--; }
                if (chrono.m < 0) { chrono.m = 59; chrono.h--; }
                if (chrono.h < 0) { chrono.h = 23; chrono.j--; }
                if (chrono.j < 0) { chrono.j = 0; chrono.h = 0; chrono.m = 0; chrono.s = 0; }
                majTimer();
                if (chrono.j === 0 && chrono.h === 0 && chrono.m === 0 && chrono.s === 0) {
                    clearInterval(intervalId);
                    passerAArrive();
                }
            }, 1000);
        }

        function passerAArrive() {
            if (!colisCourant) return;
            const dest = ville(colisCourant.destination);
            const badge = document.getElementById('statut-badge-carte');
            badge.textContent = 'Livré';
            badge.className = 'badge livre';
            document.getElementById('resume-arrivee').style.display = 'block';
            majFrise(5);
            if (globeOk) Globe.afficherArrivee(dest, { immediat: false });
            annoncer('Colis ' + colisCourant.numero + ' arrivé à destination (' + (dest ? dest.nom : '') + ').');
            if (testTimer) { clearTimeout(testTimer); testTimer = null; }
        }

        /* ---------- Mode test : arrivée forcée après N secondes ---------- */
        function lancerTestArrivee() {
            if (testTimer) clearTimeout(testTimer);
            const n = CONFIG.GLOBE.ARRIVEE_TEST_SECONDES;
            if (n > 0) {
                testTimer = setTimeout(passerAArrive, n * 1000);
            }
        }

        /* ---------- Annonce lecteur d'écran ---------- */
        function annoncer(texte) {
            const el = document.getElementById('suivi-annonce');
            if (el) el.textContent = texte;
        }

        /* ---------- Formulaire ---------- */
        const form = document.getElementById('form-suivi-page');
        const champErreur = document.getElementById('suivi-erreur');

        if (form) {
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                const num = document.getElementById('tracking-number-page').value.trim();

                // Vide
                if (!num) {
                    afficherErreur('Veuillez saisir un numéro de colis.');
                    if (globeOk) Globe.reinitialiser();
                    document.getElementById('suivi-resume').style.display = 'none';
                    document.getElementById('tracking-result-page').style.display = 'none';
                    return;
                }

                const colis = trouverColis(num);

                // Introuvable
                if (!colis) {
                    afficherErreur('Aucun colis trouvé pour ce numéro. Essayez Vxk-2026-001, VXK 2026 002 ou vxk2026003.');
                    if (globeOk) Globe.reinitialiser();
                    document.getElementById('suivi-resume').style.display = 'none';
                    document.getElementById('tracking-result-page').style.display = 'none';
                    if (intervalId) clearInterval(intervalId);
                    if (testTimer) clearTimeout(testTimer);
                    return;
                }

                effacerErreur();
                afficherColis(colis);
            });
        }

        function afficherErreur(msg) {
            champErreur.textContent = msg;
            champErreur.style.display = 'block';
        }
        function effacerErreur() {
            champErreur.style.display = 'none';
            champErreur.textContent = '';
        }
    });
})();