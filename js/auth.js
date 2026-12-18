/* ============================================================
   VyRixcoli — auth.js
   Authentification (démo), rôles, génération du menu par rôle,
   protection des pages (requireRole).
   ============================================================ */

const Auth = (function () {
    'use strict';

    /* ---------- Rôles ---------- */
    const ROLE_CLIENT = 'client';
    const ROLE_TRANSITAIRE = 'transitaire';

    /* ---------- Session ---------- */
    function utilisateurCourant() {
        return Api.utilisateurCourant();
    }

    function estConnecte() {
        return !!utilisateurCourant();
    }

    function estClient() {
        const u = utilisateurCourant();
        return u && u.role === ROLE_CLIENT;
    }

    function estTransitaire() {
        const u = utilisateurCourant();
        return u && u.role === ROLE_TRANSITAIRE;
    }

    function deconnecter() {
        Api.deconnecter();
        rediriger(VYR.racine() + 'index.html');
    }

    function rediriger(url) {
        window.location.href = url;
    }

    /* ---------- Protection des pages par rôle ---------- */
    // requireRole('client') : si le rôle ne correspond pas → connexion.html
    function requireRole(role) {
        const u = utilisateurCourant();
        if (!u) {
            rediriger(VYR.prefixe() + 'connexion.html');
            return false;
        }
        if (u.role !== role) {
            rediriger(VYR.prefixe() + 'acces-refuse.html');
            return false;
        }
        // Un transitaire sans abonnement actif est limité à abonnement.html
        // et à ses dossiers en cours (gère les autres pages séparément).
        return true;
    }

    /* ---------- Bandeau d'état du site ---------- */
    function injecterBandeauDemo() {
        if (!CONFIG.MODE_DEMO) return;
        const surServeur = typeof Api !== 'undefined' && Api.estSurServeur && Api.estSurServeur();

        const bandeau = document.createElement('div');
        bandeau.className = 'bandeau-demo';
        bandeau.innerHTML =
            '<span class="bandeau-demo-titre">' +
                (surServeur ? 'Serveur actif' : 'Mode démonstration') + '</span>' +
            '<span class="bandeau-demo-detail">' + (surServeur
                /* Le texte précisait encore que les dossiers et la
                   messagerie restaient dans le navigateur : c'était vrai
                   avant le passage au serveur, plus maintenant. */
                ? 'Comptes, dossiers et messagerie réels. Accès gratuit en cours.'
                : 'Aucun serveur : la connexion ne fonctionne pas. Démarrez serveur/server.js puis ouvrez http://localhost:3000.') +
            '</span>';

        document.body.prepend(bandeau);

        /* Le bandeau est en position fixe, devant le menu. La hauteur
           reserved au contenu etait en dur (30 px) : des que le texte
           passait a la ligne — donc sur mobile — il recouvrait la
           navigation. On mesure la hauteur reelle et on la publie en
           variable CSS, ce qui tient meme si le texte change. */
        function mesurer() {
            const h = Math.round(bandeau.getBoundingClientRect().height);
            document.documentElement.style.setProperty('--hauteur-bandeau', h + 'px');
        }
        mesurer();
        if (window.ResizeObserver) new ResizeObserver(mesurer).observe(bandeau);
        else window.addEventListener('resize', mesurer);
    }

    /* ---------- Génération du menu selon le rôle ---------- */
    function construireMenu() {
        const u = utilisateurCourant();
        const conteneur = document.querySelector('.nav-links');
        const nav = document.querySelector('.main-nav');
        if (!conteneur || !nav) return;

        // Bouton « Nouveau dossier » (client) — injecté avant les liens
        let btnNouveau = '';
        if (u && u.role === ROLE_CLIENT) {
            /* Wrappé dans un <li> : un <a> nu directement dans un <ul>
               casse la structure de liste. Un lecteur d'écran ne sait
               alors plus combien d'entrées de menu il annonce. */
            btnNouveau = '<li class="nav-nouveau"><a href="' + VYR.prefixe() + 'nouveau-dossier.html" class="btn btn-primary btn-nouveau">+ Nouveau dossier</a></li>';
        }

        /* Lien d'administration : seulement pour les comptes marqués
           est_admin côté serveur (le droit est revérifié par l'API). */
        const lienAdmin = (u && u.estAdmin)
            ? '<a href="' + VYR.prefixe() + 'admin.html">Administration</a>'
            : '';

        let items = '';

        if (!u) {
            /* VISITEUR : le menu se réduit à l'essentiel.
               - sur l'accueil : un bouton vers la connexion ;
               - sur la connexion : un bouton vers l'accueil ;
               - ailleurs (pages légales, contact) : les deux. */
            const page = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
            const accueil = '<li><a href="' + VYR.accueil() + '" class="nav-link" data-page="index.html">Accueil</a></li>';
            const connexion = '<li><a href="' + VYR.prefixe() + 'connexion.html" class="nav-link btn-account" data-page="connexion.html">Connexion / Inscription</a></li>';
            if (page === 'index.html' || page === '') items = connexion;
            else if (page === 'connexion.html') items = accueil;
            else items = accueil + connexion;
            nav.classList.add('nav-visiteur');
        } else if (u.estMaritime) {
            /* SOCIÉTÉ MARITIME : espace dédié, messagerie et compte. */
            items =
                '<li><a href="' + VYR.prefixe() + 'maritime.html" class="nav-link" data-page="maritime.html">Mon espace maritime</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'messagerie.html" class="nav-link nav-messagerie" data-page="messagerie.html">Messagerie<span class="pastille pastille-messagerie" style="display:none"></span></a></li>' +
                '<li class="nav-actions">' +
                    '<button class="icone-cloche" aria-label="Notifications" title="Notifications"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span class="pastille pastille-notifs" style="display:none"></span></button>' +
                    '<div class="menu-utilisateur">' +
                        '<button class="btn-user" aria-haspopup="true">' + initiales(u.nom) + '</button>' +
                        '<div class="menu-utilisateur-liste">' +
                            '<a href="' + VYR.prefixe() + 'compte.html">Mon compte</a>' +
                            lienAdmin +
                            '<button class="deconnexion">Déconnexion</button>' +
                        '</div>' +
                    '</div>' +
                '</li>';
        } else if (u.role === ROLE_CLIENT) {
            /* CLIENT */
            items =
                '<li><a href="' + VYR.racine() + 'index.html" class="nav-link" data-page="index.html">Accueil</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'simulateur.html" class="nav-link" data-page="simulateur.html">Simulateur</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'guide.html" class="nav-link" data-page="guide.html">Guide</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'mes-dossiers.html" class="nav-link" data-page="mes-dossiers.html">Mes dossiers</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'favoris.html" class="nav-link" data-page="favoris.html">Favoris</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'messagerie.html" class="nav-link nav-messagerie" data-page="messagerie.html">Messagerie<span class="pastille pastille-messagerie" style="display:none"></span></a></li>' +
                '<li class="nav-actions">' +
                    '<button class="icone-cloche" aria-label="Notifications" title="Notifications"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span class="pastille pastille-notifs" style="display:none"></span></button>' +
                    '<div class="menu-utilisateur">' +
                        '<button class="btn-user" aria-haspopup="true">' + initiales(u.nom) + '</button>' +
                        '<div class="menu-utilisateur-liste">' +
                            '<a href="' + VYR.prefixe() + 'compte.html">Mon compte</a>' +
                            lienAdmin +
                            '<button class="deconnexion">Déconnexion</button>' +
                        '</div>' +
                    '</div>' +
                '</li>';
        } else if (u.role === ROLE_TRANSITAIRE) {
            /* TRANSITAIRE */
            const ab = Api.statutAbonnement(u.id);
            /* Badge d'abonnement. L'essai n'est pas encore un abonnement
               payé : on l'affiche comme tel, avec le compte à rebours,
               pour que le transitaire voie clairement qu'il a un délai. */
            /* Le libellé du lien est déjà « Abonnement » : le répéter
               dedans faisait un lien de 246 px, qui poussait le menu
               hors de l'écran sur un ordinateur portable. Le mot vient
               donc de Api, jamais de la clé brute de la base. */
            let badgeAb;
            if (ab.accesGratuit) {
                badgeAb = '<span class="badge-ab badge-ab-actif">Gratuit</span>';
            } else if (ab.statut === 'actif') {
                badgeAb = '<span class="badge-ab badge-ab-actif">Actif</span>';
            } else if (ab.statut === 'essai') {
                badgeAb = '<span class="badge-ab badge-ab-actif">Essai · ' + (ab.joursRestants || 0) + ' j</span>';
            } else {
                const retard = ab.joursRetard ? ' · ' + ab.joursRetard + ' j' : '';
                badgeAb = '<span class="badge-ab badge-ab-expire">' + Api.libelleStatutAbonnement(ab.statut) + retard + '</span>';
            }
            items =
                '<li><a href="' + VYR.prefixe() + 'tableau-de-bord.html" class="nav-link" data-page="tableau-de-bord.html">Tableau de bord</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'dossiers-recus.html" class="nav-link" data-page="dossiers-recus.html">Dossiers reçus</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'messagerie.html" class="nav-link nav-messagerie" data-page="messagerie.html">Messagerie<span class="pastille pastille-messagerie" style="display:none"></span></a></li>' +
                '<li><a href="' + VYR.prefixe() + 'abonnement.html" class="nav-link" data-page="abonnement.html">Abonnement ' + badgeAb + '</a></li>' +
                '<li><a href="' + VYR.prefixe() + 'profil-transitaire.html?id=' + u.id + '" class="nav-link" data-page="profil-transitaire.html">Mon profil public</a></li>' +
                '<li class="nav-actions">' +
                    '<button class="icone-cloche" aria-label="Notifications" title="Notifications"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span class="pastille pastille-notifs" style="display:none"></span></button>' +
                    '<div class="menu-utilisateur">' +
                        '<button class="btn-user" aria-haspopup="true">' + initiales(u.nom) + '</button>' +
                        '<div class="menu-utilisateur-liste">' +
                            '<a href="' + VYR.prefixe() + 'compte.html">Mon compte</a>' +
                            lienAdmin +
                            '<button class="deconnexion">Déconnexion</button>' +
                        '</div>' +
                    '</div>' +
                '</li>';
        }

        conteneur.innerHTML = items;
        if (btnNouveau) {
            conteneur.insertAdjacentHTML('afterbegin', btnNouveau);
        }

        /* Le choix clair/sombre ne dépend pas du compte : le bouton
           est reposé à chaque reconstruction du menu. */
        if (window.Theme && Theme.injecterBouton) Theme.injecterBouton(conteneur);

        // Marquer le lien actif selon la page courante
        marquerPageActive();

        // Raccourcis menu utilisateur
        const btnUser = nav.querySelector('.btn-user');
        const listeUser = nav.querySelector('.menu-utilisateur-liste');
        if (btnUser && listeUser) {
            btnUser.addEventListener('click', function (e) {
                e.stopPropagation();
                listeUser.classList.toggle('open');
            });
            document.addEventListener('click', function () {
                listeUser.classList.remove('open');
            });
        }
        const btnDeco = nav.querySelector('.deconnexion');
        if (btnDeco) btnDeco.addEventListener('click', deconnecter);
    }

    function initiales(nom) {
        if (!nom) return '?';
        return nom.split(' ').map(p => p.charAt(0).toUpperCase()).slice(0, 2).join('');
    }

    function marquerPageActive() {
        const page = window.location.pathname.split('/').pop() || 'index.html';
        document.querySelectorAll('.nav-link[data-page]').forEach(a => {
            if (a.getAttribute('data-page') === page) {
                a.classList.add('active');
            } else {
                a.classList.remove('active');
            }
        });
    }

    /* ---------- Pastilles de notification / messagerie ---------- */
    function mettreAJourPastilles() {
        const u = utilisateurCourant();
        if (!u) return;
        const nonLusNotifs = Api.notificationsNonLues(u.id);
        const convs = Api.listerConversations(u.id, u.role);
        const nonLusMsg = convs.reduce((acc, c) => acc + (c.nonLus || 0), 0);

        document.querySelectorAll('.pastille-notifs').forEach(el => {
            el.style.display = nonLusNotifs > 0 ? 'inline-flex' : 'none';
            el.textContent = nonLusNotifs;
        });
        document.querySelectorAll('.pastille-messagerie').forEach(el => {
            el.style.display = nonLusMsg > 0 ? 'inline-flex' : 'none';
            el.textContent = nonLusMsg;
        });
    }

    /* ---------- Panneau notifications déroulant ---------- */
    function construirePanneauNotifications() {
        const nav = document.querySelector('.main-nav');
        if (!nav) return;
        const existant = nav.querySelector('.panneau-notifs');
        if (existant) existant.remove();

        const u = utilisateurCourant();
        if (!u) return;
        const notifs = Api.listerNotifications(u.id).slice(0, 8);

        const panneau = document.createElement('div');
        panneau.className = 'panneau-notifs';
        panneau.innerHTML =
            '<div class="panneau-notifs-tete">' +
                '<strong>Notifications</strong>' +
                '<a href="' + VYR.prefixe() + 'notifications.html">Tout voir</a>' +
            '</div>' +
            '<div class="panneau-notifs-liste">' +
                (notifs.length === 0
                    ? '<div class="panneau-notifs-vide">Aucune notification</div>'
                    : notifs.map(n =>
                        '<a href="' + VYR.lien(n.lien) + '" class="panneau-notif ' + (n.lu ? '' : 'non-lu') + '" data-id="' + n.id + '">' +
                            '<span class="panneau-notif-texte">' + echapperHtml(n.texte) + '</span>' +
                            '<span class="panneau-notif-date">' + n.creeLe.slice(0, 10) + '</span>' +
                        '</a>'
                    ).join('')
                ) +
            '</div>';

        nav.appendChild(panneau);

        // Cloche : ouvrir/fermer le panneau
        const cloche = nav.querySelector('.icone-cloche');
        if (cloche) {
            cloche.addEventListener('click', function (e) {
                e.stopPropagation();
                panneau.classList.toggle('open');
                if (panneau.classList.contains('open')) {
                    // Marquer les notifications non lues comme lues à l'ouverture
                    notifs.forEach(n => { if (!n.lu) Api.marquerNotificationLue(n.id); });
                    mettreAJourPastilles();
                }
            });
            document.addEventListener('click', function () {
                panneau.classList.remove('open');
            });
        }
    }

    function echapperHtml(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* ---------- Nettoyage des pages publiques ----------
       Un visiteur ne doit voir aucun lien vers les pages réservées
       aux comptes connectés. Sur l'accueil : boutons du hero et
       section de suivi. Partout : colonne « Navigation » du pied de
       page (les liens légaux et le contact restent). */
    function nettoyerPourVisiteur() {
        if (utilisateurCourant()) return;
        const page = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();

        if (page === 'index.html' || page === '') {
            const heroBoutons = document.querySelector('.hero-buttons');
            if (heroBoutons) heroBoutons.remove();
            document.querySelectorAll('.colis-tracking').forEach(function (section) {
                section.remove();
            });
        }

        document.querySelectorAll('.footer-nav').forEach(function (bloc) {
            const titre = bloc.querySelector('h3');
            if (titre && /navigation/i.test(titre.textContent)) bloc.remove();
        });
    }

    /* ---------- Init sur chaque page ---------- */
    function init() {
        injecterBandeauDemo();
        construireMenu();
        nettoyerPourVisiteur();
        construirePanneauNotifications();
        mettreAJourPastilles();
    }

    return {
        init,
        utilisateurCourant,
        estConnecte,
        estClient,
        estTransitaire,
        deconnecter,
        requireRole,
        construireMenu,
        mettreAJourPastilles,
        construirePanneauNotifications,
        initiales
    };
})();
