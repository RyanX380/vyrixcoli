/* ============================================================
   VyRixcoli — reinitialiser.js
   Page « Nouveau mot de passe » : lit le jeton dans l'URL et
   appelle le serveur. Le jeton n'est jamais réutilisable.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        const form = document.getElementById('form-reinit');
        if (!form) return;

        const msg = document.getElementById('msg-reinit');
        const btn = document.getElementById('btn-reinit');
        const jeton = new URLSearchParams(location.search).get('jeton') || '';

        if (!/^[0-9a-f]{64}$/i.test(jeton)) {
            btn.disabled = true;
            msg.innerHTML = '<div class="alerte alerte-danger"><span>' +
                'Lien invalide ou expiré. Demandez un nouveau lien depuis la ' +
                '<a href="' + VYR.prefixe() + 'connexion.html" style="color:var(--lien);">page de connexion</a>.' +
                '</span></div>';
            return;
        }

        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            const mdp = document.getElementById('reinit-mdp').value;
            const confirmation = document.getElementById('reinit-confirmation').value;

            if (!mdp || mdp !== confirmation) {
                msg.innerHTML = '<div class="alerte alerte-danger"><span>' +
                    'Les deux saisies ne correspondent pas.</span></div>';
                return;
            }

            btn.disabled = true;
            btn.textContent = 'Enregistrement…';
            try {
                const r = await Api.reinitialiserMotDePasse(jeton, mdp);
                form.reset();
                msg.innerHTML = '<div class="alerte alerte-success"><span>' +
                    (r.message || 'Mot de passe modifié.') + ' ' +
                    '<a href="' + VYR.prefixe() + 'connexion.html" style="color:var(--lien);">Se connecter</a>' +
                    '</span></div>';
                btn.textContent = 'Mot de passe modifié';
            } catch (err) {
                msg.innerHTML = '<div class="alerte alerte-danger"><span>' +
                    err.message + '</span></div>';
                btn.disabled = false;
                btn.textContent = 'Changer mon mot de passe';
            }
        });
    });
})();
