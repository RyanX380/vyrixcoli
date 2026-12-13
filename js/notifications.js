/* ============================================================
   VyRixcoli — notifications.js
   Gestion UI des notifications (page complète, panneau).
   La logique données est dans api.js.
   ============================================================ */

const NotificationsUI = (function () {
    'use strict';

    function charger() {
        const u = Auth.utilisateurCourant();
        if (!u) { window.location.href = VYR.prefixe() + 'connexion.html'; return; }

        const liste = document.getElementById('liste-notifications');
        if (!liste) return;

        const notifs = Api.listerNotifications(u.id);
        if (notifs.length === 0) {
            liste.innerHTML = '<div class="vide">Aucune notification pour le moment.</div>';
            return;
        }

        liste.innerHTML = notifs.map(n =>
            '<a href="' + VYR.lien(n.lien) + '" class="notification-item ' + (n.lu ? '' : 'non-lu') + '" data-id="' + n.id + '">' +
                '<span class="notification-icone">' + iconeType(n.type) + '</span>' +
                '<div class="notification-corps">' +
                    '<span class="notification-texte">' + echapper(n.texte) + '</span>' +
                    '<span class="notification-meta">' + n.type + ' • ' + n.creeLe.slice(0, 16).replace('T', ' ') + '</span>' +
                '</div>' +
                (!n.lu ? '<span class="notification-point"></span>' : '') +
            '</a>'
        ).join('');

        // Marquer comme lu au clic
        liste.querySelectorAll('.notification-item').forEach(el => {
            el.addEventListener('click', function () {
                Api.marquerNotificationLue(el.getAttribute('data-id'));
                Auth.mettreAJourPastilles();
            });
        });
    }

    function iconeType(type) {
        const map = {
            message: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
            statut: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/></svg>',
            avis: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
            abonnement: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
            dossier: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/></svg>'
        };
        return map[type] || map.dossier;
    }

    function echapper(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    return { charger };
})();
