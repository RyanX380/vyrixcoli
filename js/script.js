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

        /* Régime douanier : IM4 par défaut. Pour un autre régime, les
           droits peuvent être suspendus ou différents - on le dit et on
           ne calcule rien (le calcul est de toute façon suspendu). */
        const selRegime = document.getElementById('regime-simulateur');
        const msgRegime = document.getElementById('regime-message');
        if (selRegime && typeof Api !== 'undefined' && Api.listerRegimes) {
            Api.listerRegimes().then(r => {
                selRegime.innerHTML = (r.regimes || []).map(x =>
                    '<option value="' + x.code + '">' + x.code + ' - ' + x.nom + '</option>').join('');
                selRegime.value = 'IM4';
            }).catch(() => { /* la liste par défaut reste */ });

            selRegime.addEventListener('change', function () {
                const im4 = this.value === 'IM4';
                if (msgRegime) {
                    msgRegime.style.display = im4 ? 'none' : 'block';
                    msgRegime.textContent = im4 ? '' :
                        'Régime ' + this.value + ' : les droits peuvent être suspendus ou différents. ' +
                        'Le calcul n\'est pas disponible pour ce régime : consultez votre transitaire.';
                }
            });
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            /* Le calcul est suspendu tant que les taux ne sont pas
               confirmés : le bouton est désactivé dans la page. */
            const bouton = document.getElementById('btn-estimer');
            if (bouton && bouton.disabled) return;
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

            /* Prélèvements communautaires : matrice ORIGINE x DESTINATION
               (PCS, PC, PUA ; PC-AES réservé aux destinations AES).
               Voir js/taxes.js. */
            const lignesPrel = (window.VYR_TAXES ? VYR_TAXES.prelevements(origine, pays) : [])
                .map(l => ({ cle: l.cle, t: l.taux, m: base * l.taux, aConfirmer: l.aConfirmer }));
            const prelevement = lignesPrel.reduce((s, l) => s + l.m, 0);
            const avertissementPrel = window.VYR_TAXES
                ? VYR_TAXES.avertissement(origine, pays) : null;

            const ri = taux.redevanceInformatique;
            const transport = poids * taux.transportParKg;
            const frais = taux.fraisDossier;
            const majoration = (envoi === 'express') ? 1.25 : 1.0;

            /* La TVA porte sur la valeur en douane augmentée des droits
               et taxes qui la grèvent. */
            const baseTva = base + dd + rs + rau + aib + prelevement;
            const tva = baseTva * tauxTva;

            /* Total = droits et taxes seuls. Transport et dossier hors total. */
            const total = Math.round(dd + prelevement + rs + rau + aib + tva + ri);

            document.getElementById('total-estime').textContent =
                total.toLocaleString('fr-FR') + ' ' + CONFIG.DEVISE;

            const detail = document.getElementById('detail');
            let html = ligne(
                tDd > 0
                    ? 'Droits de douane (' + formaterTaux(tDd) + ' %)'
                    : 'Droits de douane — taux non renseigné',
                Math.round(dd));

            lignesPrel.forEach(l => {
                const nom = VYR_TAXES.LIBELLES[l.cle] + (l.aConfirmer ? ' — à confirmer' : '');
                html += ligne(nom + ' (' + formaterTaux(l.t) + ' %)', Math.round(l.m));
            });
            if (avertissementPrel) {
                html += '<tr><td colspan="2" style="padding:var(--espace-sm); font-size:.8rem; color:var(--gris-clair);">' +
                    avertissementPrel + '</td></tr>';
            }
            html += ligne('Redevance Statistique (' + formaterTaux(taux.redevances.rs) + ' %)', Math.round(rs));
            html += ligne('Redevance d\'Aménagement Urbain (' + formaterTaux(taux.redevances.rau) + ' %)', Math.round(rau));
            html += ligne('Acompte assis sur le bénéfice (' + formaterTaux(taux.redevances.aib) + ' %)', Math.round(aib));
            html += ligne('TVA (' + formaterTaux(tauxTva) + ' %)', Math.round(tva));
            html += ligne('Redevance informatique', ri);
            html += ligne('Hors total : transport indicatif (' + poids + ' kg)', Math.round(transport * majoration));
            html += ligne('Hors total : frais de dossier (indicatif)', frais);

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

    /* ---------- Régimes douaniers (guide.html) ---------- */
    function initRegimes() {
        const zone = document.getElementById('regimes-liste');
        if (!zone || typeof Api === 'undefined' || !Api.listerRegimes) return;

        const onglets = document.querySelectorAll('#regimes-onglets .onglet');
        let donnees = null;
        let famille = 'importation';
        let regimeChoisi = 'IM4';

        /* Intention du dernier dossier du client : sa fiche probable
           est mise en avant. Sans dossier, IM4 (le cas courant). */
        const u = (typeof Auth !== 'undefined') ? Auth.utilisateurCourant() : null;
        let intention = null;
        if (u && u.role === 'client') {
            const dossiers = (Api.listerDossiers('client', u.id) || []).slice()
                .sort((a, b) => String(b.creeLe || '').localeCompare(String(a.creeLe || '')));
            if (dossiers[0] && dossiers[0].colis) intention = dossiers[0].colis.intention || null;
        }

        function rendre() {
            if (!donnees) return;
            zone.innerHTML = (donnees.regimes || [])
                .filter(r => r.famille === famille)
                .map(r => {
                    const classes = ['step-card'];
                    if (r.courant) classes.push('regime-courant');
                    if (r.code === regimeChoisi) classes.push('regime-choisi');
                    return '<article class="' + classes.join(' ') + '">' +
                        '<div class="regime-code">' + r.code + '</div>' +
                        '<h3>' + r.nom + '</h3>' +
                        '<p>' + r.explication + '</p>' +
                        '<p class="regime-exemple"><strong>Exemple :</strong> ' + r.exemple + '</p>' +
                        (r.code === regimeChoisi
                            ? '<span class="badge transit">Votre cas probable</span>' : '') +
                        '</article>';
                }).join('');
        }

        onglets.forEach(btn => {
            btn.addEventListener('click', function () {
                onglets.forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                famille = this.getAttribute('data-famille');
                rendre();
            });
        });

        Api.listerRegimes().then(r => {
            donnees = r;
            const i = (r.intentions || []).find(x => x.id === intention);
            if (i) regimeChoisi = i.regime;
            rendre();
        }).catch(() => { /* la section reste vide sans serveur */ });
    }

    /* ---------- Contact ---------- */
    function initContact() {
        const form = document.getElementById('form-contact');
        if (!form) return;
        form.addEventListener('submit', async function (e) {
            e.preventDefault();

            let message = document.getElementById('msg-contact');
            if (!message) {
                message = document.createElement('div');
                message.id = 'msg-contact';
                message.style.marginTop = 'var(--espace-md)';
                form.appendChild(message);
            }

            const bouton = form.querySelector('button[type=submit]');
            if (bouton) { bouton.disabled = true; bouton.textContent = 'Envoi…'; }
            try {
                const r = await Api.envoyerContact({
                    nom: document.getElementById('contact-nom').value,
                    email: document.getElementById('contact-email').value,
                    message: document.getElementById('contact-message').value
                });
                form.reset();
                message.innerHTML = '<div class="alerte alerte-success"><span>' +
                    (r.message || 'Message envoyé.') + '</span></div>';
            } catch (err) {
                message.innerHTML = '<div class="alerte alerte-danger"><span>' +
                    err.message + '</span></div>';
            } finally {
                if (bouton) { bouton.disabled = false; bouton.textContent = 'Envoyer'; }
            }
        });
    }

    /* ---------- Démarrage ---------- */
    /* Le suivi est piloté uniquement par js/suivi.js sur suivi.html.
       L'ancien formulaire factice de l'accueil a été retiré. */
    document.addEventListener('DOMContentLoaded', function () {
        initCommune();
        initFaq();
        initRegimes();
        initSimulateur();
        initStats();
        initContact();
    });
})();
