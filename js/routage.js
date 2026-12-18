/* ============================================================
   VyRixcoli — routage.js
   Routage : protection des pages par rôle et par abonnement.
   Appelé sur chaque page protégée.
   ============================================================ */

const Routage = (function () {
    'use strict';

    /* ---------- Pages protégées par rôle ---------- */

    /* La liste des pages client. Les deux dernières y manquaient :
       un client créait son dossier, puis était renvoyé vers
       « Accès non autorisé » au moment de choisir son transitaire —
       le parcours était donc impossible à terminer, alors que tout le
       reste fonctionnait. Le contrôle 11 de verif-site.js le vérifie.

       Attention : pas de commentaire à l'intérieur du tableau. Un
       outil qui lit la liste de la première crochette ouvrante à la
       première crochetante fermante y verrait les mots entre
       apostrophes comme des entrées, et croirait la liste cassée. */
    const PAGES_CLIENT = [
        'nouveau-dossier.html',
        'mes-dossiers.html',
        'dossier.html',
        'favoris.html',
        'messagerie.html',
        'notifications.html',
        'compte.html',
        'transitaires-disponibles.html',
        'suivi-demande.html',
        'profil-transitaire.html'
    ];

    const PAGES_TRANSITAIRE = [
        'tableau-de-bord.html',
        'dossiers-recus.html',
        'abonnement.html',
        'profil-transitaire.html',
        'messagerie.html',
        'notifications.html',
        'compte.html',
        'dossier.html'
    ];

    /* ---------- Vérification ---------- */
    function proteger() {
        const u = Auth.utilisateurCourant();
        const page = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();

        // Page publique : rien à faire. Le reste exige un compte
        // connecté (le serveur applique la même règle avant d'envoyer
        // la page).
        const publique = [
            'index.html', 'connexion.html', 'reinitialiser.html',
            'confidentialite.html', 'mentions-legales.html', 'acces-refuse.html',
            'contact.html', 'a-propos.html'
        ];
        if (publique.includes(page)) return true;

        if (!u) {
            window.location.href = VYR.prefixe() + 'connexion.html';
            return false;
        }

        // Espace maritime : un compte de société maritime n'ouvre que
        // ses pages (son rôle de base reste « client »).
        if (u.estMaritime) {
            const pagesMaritime = ['maritime.html', 'compte.html',
                'notifications.html', 'messagerie.html'];
            if (!pagesMaritime.includes(page)) {
                window.location.href = VYR.prefixe() + 'maritime.html';
                return false;
            }
            return true;
        }

        // Rôle requis
        if (u.role === 'client' && !PAGES_CLIENT.includes(page)) {
            window.location.href = VYR.prefixe() + 'acces-refuse.html';
            return false;
        }
        if (u.role === 'transitaire' && !PAGES_TRANSITAIRE.includes(page)) {
            window.location.href = VYR.prefixe() + 'acces-refuse.html';
            return false;
        }

        // Transitaire non en règle (délai de paiement dépassé, ou
        // abonnement expiré) : accès limité à abonnement.html et à ses
        // dossiers en cours. Un essai en cours reste un compte en règle :
        // c'est tout l'intérêt du délai accordé après l'inscription.
        if (u.role === 'transitaire') {
            const ab = Api.statutAbonnement(u.id);
            const pagesAutoriseesSansAbonnement = [
                'abonnement.html', 'tableau-de-bord.html', 'dossiers-recus.html',
                'messagerie.html', 'compte.html', 'notifications.html'
            ];
            if (!Api.abonnementEnRegle(ab) && !pagesAutoriseesSansAbonnement.includes(page)) {
                // Rediriger vers la page d'abonnement avec un message
                window.location.href = VYR.prefixe() + 'abonnement.html?expire=1';
                return false;
            }
        }

        return true;
    }

    return { proteger };
})();
