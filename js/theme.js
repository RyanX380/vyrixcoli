/* ============================================================
   VyRixcoli — thème clair / sombre
   ------------------------------------------------------------
   - sans choix enregistré, le thème suit le réglage du système ;
   - un clic sur le bouton du menu enregistre un choix explicite ;
   - le thème est posé sur <html data-theme="sombre">, ce qui
     active la couche sombre de css/style.css.

   Le script inline du <head> applique déjà le thème avant le
   premier rendu (pas de flash clair) ; ce fichier synchronise le
   bouton et écoute les changements du système.
   ============================================================ */

(function () {
    'use strict';

    var CLE = 'vyr-theme';
    var racine = document.documentElement;
    var media = window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    var ICONE_LUNE =
        '<svg class="icone-lune" viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
        'stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

    var ICONE_SOLEIL =
        '<svg class="icone-soleil" viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
        'stroke-linejoin="round" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="4"/>' +
        '<path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41' +
        'M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41"/></svg>';

    function preference() {
        try { return localStorage.getItem(CLE); } catch (e) { return null; }
    }

    function enregistrer(theme) {
        try { localStorage.setItem(CLE, theme); } catch (e) { /* mode privé */ }
    }

    function courant() {
        return racine.getAttribute('data-theme') === 'sombre' ? 'sombre' : 'clair';
    }

    function majBoutons() {
        var sombre = courant() === 'sombre';
        var libelle = sombre
            ? 'Activer le mode clair'
            : 'Activer le mode sombre';
        document.querySelectorAll('.theme-toggle').forEach(function (b) {
            b.setAttribute('aria-label', libelle);
            b.setAttribute('title', libelle);
            b.setAttribute('aria-pressed', sombre ? 'true' : 'false');
        });
    }

    function appliquer(theme) {
        if (theme === 'sombre') {
            racine.setAttribute('data-theme', 'sombre');
        } else {
            racine.removeAttribute('data-theme');
        }
        majBoutons();
    }

    function basculer() {
        var nouveau = courant() === 'sombre' ? 'clair' : 'sombre';
        enregistrer(nouveau);
        appliquer(nouveau);
    }

    /* Ajoute le bouton directement dans la barre, avant le burger :
       il reste ainsi visible même quand le menu est replié. Appelé
       par auth.js après chaque reconstruction du menu, et par
       demarrer() en secours. */
    function injecterBouton(conteneur) {
        var nav = (conteneur && conteneur.closest('.main-nav')) ||
                  document.querySelector('.main-nav');
        if (!nav) return;

        /* Nettoyage d'une éventuelle ancienne version dans le menu. */
        var ancienLi = nav.querySelector('.nav-links .nav-theme');
        if (ancienLi) ancienLi.remove();

        var existant = nav.querySelector('.theme-toggle');
        if (existant) {
            majBoutons();
            return;
        }

        var bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'theme-toggle';
        bouton.innerHTML =
            '<span class="icone-lune">' + ICONE_LUNE + '</span>' +
            '<span class="icone-soleil">' + ICONE_SOLEIL + '</span>';

        var burger = nav.querySelector('.burger');
        if (burger) nav.insertBefore(bouton, burger);
        else nav.appendChild(bouton);

        bouton.addEventListener('click', basculer);
        majBoutons();
    }

    function demarrer() {
        var conteneur = document.querySelector('.nav-links');
        if (conteneur) injecterBouton(conteneur);
        majBoutons();
    }

    /* Tant que l'utilisateur n'a rien choisi, on suit le système. */
    if (media) {
        var surChangement = function (e) {
            if (!preference()) appliquer(e.matches ? 'sombre' : 'clair');
        };
        if (media.addEventListener) media.addEventListener('change', surChangement);
        else if (media.addListener) media.addListener(surChangement);
    }

    document.addEventListener('DOMContentLoaded', demarrer);
    /* auth.js construit le menu pendant DOMContentLoaded : on repasse
       après le chargement complet pour ne jamais laisser le menu sans
       bouton. */
    window.addEventListener('load', demarrer);

    window.Theme = {
        appliquer: appliquer,
        basculer: basculer,
        injecterBouton: injecterBouton,
        courant: courant
    };
})();
