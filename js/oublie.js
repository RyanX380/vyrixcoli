/* ============================================================
   VyRixcoli — oublie.js
   Page de connexion : demander un lien de réinitialisation par
   e-mail. La réponse est la même que le compte existe ou non.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        const ouvrir = document.getElementById('ouvrir-oublie');
        const form = document.getElementById('form-oublie');
        if (!ouvrir || !form) return;

        ouvrir.addEventListener('click', function () {
            const visible = form.style.display !== 'none';
            form.style.display = visible ? 'none' : 'block';
            if (!visible) document.getElementById('oublie-email').focus();
        });

        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            const email = document.getElementById('oublie-email').value.trim();
            const msg = document.getElementById('msg-oublie');
            const btn = document.getElementById('btn-oublie');
            if (!email) return;

            btn.disabled = true;
            btn.textContent = 'Envoi…';
            try {
                const r = await Api.motDePasseOublie(email);
                msg.innerHTML = '<div class="alerte alerte-success"><span>' +
                    (r.message || 'Demande envoyée.') + '</span></div>';
                form.reset();
            } catch (err) {
                msg.innerHTML = '<div class="alerte alerte-danger"><span>' +
                    err.message + '</span></div>';
            } finally {
                btn.disabled = false;
                btn.textContent = 'Recevoir un lien';
            }
        });
    });
})();
