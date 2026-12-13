/* ============================================================
   VyRixcoli — script.js
   Interactions communes + spécifiques aux pages publiques.
   Chargé en dernier (après config, api, auth, notifications, routage).
   ============================================================ */

(function () {
    'use strict';

    /* ---------- Init commune (menu, bandeau démo, pastilles) ---------- */
    function initCommune() {
        if (typeof Auth !== 'undefined' && typeof Auth.init === 'function') {
            Auth.init();
        }
        initBurger();
    }

    /* ---------- Burger mobile ---------- */
    function initBurger() {
        const burger = document.querySelector('.burger');
        const navLinks = document.querySelector('.nav-links');
        if (burger && navLinks) {
            burger.addEventListener('click', function () {
                const isOpen = navLinks.classList.toggle('open');
                burger.setAttribute('aria-expanded', isOpen);
            });
            // Fermer le menu au clic sur un lien (mobile)
            navLinks.addEventListener('click', function (e) {
                if (e.target.closest('a')) {
                    navLinks.classList.remove('open');
                    burger.setAttribute('aria-expanded', 'false');
                }
            });
        }
    }

    /* ---------- FAQ accordéon (guide.html) ---------- */
    function initFaq() {
        document.querySelectorAll('.faq-question').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const item = btn.closest('.faq-item');
                const isOpen = item.classList.contains('open');
                document.querySelectorAll('.faq-item.open').forEach(function (i) {
                    i.classList.remove('open');
                });
                if (!isOpen) item.classList.add('open');
            });
        });
    }

    /* ---------- Simulateur (simulateur.html) ---------- */
    function initSimulateur() {
        const form = document.getElementById('form-simulateur');
        if (!form) return;
        const taux = CONFIG.TAUX_SIMULATEUR;

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            const pays = document.getElementById('pays').value;
            const origine = document.getElementById('origine').value;
            const valeur = parseFloat(document.getElementById('valeur').value) || 0;
            const tauxDd = parseFloat(document.getElementById('droit-douane').value);
            const poids = parseFloat(document.getElementById('poids').value) || 0;
            const envoi = document.getElementById('envoi').value;

            if (!pays || !origine || valeur <= 0) {
                alert('Veuillez remplir tous les champs requis.');
                return;
            }

            const tauxTva = taux.tvaParPays[pays] || 0.18;
            const tDd = (isNaN(tauxDd) || tauxDd === null) ? 0 : Math.max(0, Math.min(100, tauxDd)) / 100;

            /* L'ordre suit l'exemple de la brochure de la Douane
               (page 27) : chaque poste est calculé sur la valeur en
               douane, puis la TVA s'ajoute sur la base élargie. */
            const base = valeur;

            const dd = base * tDd;
            const rs = base * taux.redevances.rs;
            const rau = base * taux.redevances.rau;
            const aib = base * taux.redevances.aib;

            /* Un seul prélèvement communautaire, selon l'ORIGINE. */
            const regle = (taux.origines || []).find(o => o.id === origine) || { prelevement: null };
            const clePrelevement = regle.prelevement;
            const tauxPrelevement = clePrelevement ? (taux.prelevements[clePrelevement] || 0) : 0;
            const prelevement = base * tauxPrelevement;

            const ri = taux.redevanceInformatique;
            const transport = poids * taux.transportParKg;
            const frais = taux.fraisDossier;
            const majoration = (envoi === 'express') ? 1.25 : 1.0;

            /* La TVA porte sur la valeur en douane augmentée des droits
               et taxes qui la grèvent. */
            const baseTva = base + dd + rs + rau + aib + prelevement;
            const tva = baseTva * tauxTva;

            const total = Math.round((baseTva + tva + ri + frais + transport) * majoration);

            document.getElementById('total-estime').textContent =
                total.toLocaleString('fr-FR') + ' ' + CONFIG.DEVISE;

            const NOMS = {
                pcs: 'Prélèvement Comm. de Solidarité',
                pc: 'Prélèvement Communaute',
                ps: 'Prélèvement de Solidarité'
            };

            const detail = document.getElementById('detail');
            let html = ligne(
                tDd > 0
                    ? 'Droits de douane (' + formaterTaux(tDd) + ' %)'
                    : 'Droits de douane — taux non renseigné',
                Math.round(dd));

            if (clePrelevement) {
                html += ligne(NOMS[clePrelevement] + ' (' + formaterTaux(tauxPrelevement) + ' %)', Math.round(prelevement));
            }
            html += ligne('Redevance Statistique (' + formaterTaux(taux.redevances.rs) + ' %)', Math.round(rs));
            html += ligne('Redevance d\'Aménagement Urbain (' + formaterTaux(taux.redevances.rau) + ' %)', Math.round(rau));
            html += ligne('Acompte assis sur le bénéfice (' + formaterTaux(taux.redevances.aib) + ' %)', Math.round(aib));
            html += ligne('TVA (' + formaterTaux(tauxTva) + ' %)', Math.round(tva));
            html += ligne('Redevance informatique', ri);
            html += ligne('Transport estimé (' + poids + ' kg)', Math.round(transport));
            html += ligne('Frais de dossier (indicatif)', frais);
            if (majoration !== 1) {
                html += ligne('Majoration express (+25 %)', Math.round(
                    (baseTva + tva + ri + frais + transport) * majoration -
                    (baseTva + tva + ri + frais + transport)));
            }

            detail.innerHTML = html;

            document.getElementById('resultat').style.display = 'block';
            document.getElementById('resultat').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        /* Les taux officiels s'écrivent avec une virgule ; les garder
           tels quels évitera qu'un lecteur les prenne pour une erreur. */
        function formaterTaux(valeur) {
            return String(Math.round(valeur * 10000) / 100);
        }

        function ligne(label, montant) {
            return '<tr style="border-bottom:1px solid var(--bordure);">' +
                '<td style="padding:var(--espace-sm);">' + label + '</td>' +
                '<td style="text-align:right; padding:var(--espace-sm);">' + montant.toLocaleString('fr-FR') + ' ' + CONFIG.DEVISE + '</td>' +
                '</tr>';
        }

        // Bouton « Créer un dossier avec cette estimation »
        const btnCreer = document.getElementById('btn-creer-dossier');
        if (btnCreer) {
            btnCreer.addEventListener('click', function () {
                const u = (typeof Auth !== 'undefined') ? Auth.utilisateurCourant() : null;
                if (!u || u.role !== 'client') {
                    alert('Connectez-vous comme client pour créer un dossier.');
                    window.location.href = VYR.prefixe() + 'connexion.html';
                    return;
                }
                window.location.href = VYR.prefixe() + 'nouveau-dossier.html';
            });
        }
    }

    /* ---------- Compteur stats (index.html) ---------- */
    function initStats() {
        const nums = document.querySelectorAll('.stat-number[data-target]');
        if (nums.length === 0 || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    const el = entry.target;
                    const target = parseInt(el.dataset.target, 10);
                    const duree = 1500;
                    const pas = target / (duree / 16);
                    let courant = 0;
                    const t = setInterval(function () {
                        courant += pas;
                        if (courant >= target) { courant = target; clearInterval(t); }
                        el.textContent = Math.round(courant).toLocaleString('fr-FR');
                    }, 16);
                    observer.unobserve(el);
                }
            });
        }, { threshold: 0.5 });
        nums.forEach(el => observer.observe(el));
    }

    /* ---------- Contact ---------- */
    function initContact() {
        const form = document.getElementById('form-contact');
        if (!form) return;
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            /* Version démo : rien n'est transmis. On le dit avant
               l'envoi pour ne pas laisser croire à un message reçu. */
            alert('Démonstration : aucun message n’est réellement envoyé. ' +
                  'Écrivez-nous sur WhatsApp au +229 01 29 49 83 29.');
            form.reset();
        });
    }

    /* ---------- Démarrage ---------- */
    /* Le suivi est piloté uniquement par js/suivi.js sur suivi.html.
       L'ancien formulaire factice de l'accueil a été retiré. */
    document.addEventListener('DOMContentLoaded', function () {
        initCommune();
        initFaq();
        initSimulateur();
        initStats();
        initContact();
    });
})();
