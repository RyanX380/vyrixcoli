/* ============================================================
   VyRixcoli — messagerie.js
   Messagerie : une conversation par dossier ACCEPTÉ uniquement.
   ============================================================ */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        if (!Routage.proteger()) return;
        const u = Auth.utilisateurCourant();
        if (!u) return;

        let conversationActive = null;
        const params = new URLSearchParams(window.location.search);
        const dossierParam = params.get('dossier');

        function chargerConversations() {
            // Filtrer : n'afficher que les dossiers ACCEPTÉS
            const dossiers = Api.listerDossiers(u.role, u.id);
            const dossiersAcceptes = dossiers.filter(d => d.statut !== 'brouillon' && d.demandeActiveId === null && d.transitaireId);

            const convs = [];
            const msgs = Api.listerMessages ? [] : []; // On va filtrer manuellement

            dossiersAcceptes.forEach(d => {
                const messagesDossier = Api.listerMessages(d.id, u.id, u.role);
                const autreId = (u.role === 'client') ? d.transitaireId : d.clientId;
                /* Nom et role fournis par le serveur. Avant, ils
                   venaient du stockage local du navigateur : sur un autre
                   appareil, le transitaire lisait « — » a la place du
                   nom du client. Le stockage local ne sert plus que de
                   secours, pour la version hors serveur. */
                const srv = Api.nomCorrespondant(d.id, autreId, u.role);
                const autre = srv
                    ? { nom: srv.nom, societe: srv.societe }
                    : (u.role === 'client')
                        ? Api.transitaireParId(autreId)
                        : (Api.listerUtilisateurs ? Api.listerUtilisateurs().find(x => x.id === autreId) : null);
                const dernier = messagesDossier[messagesDossier.length - 1];
                /* deRole n'existe plus : le serveur renvoie deId.
                   Sans cette correction, ses propres messages etaient
                   comptes comme non lus. */
                const nonLus = messagesDossier.filter(m => !m.lu && m.deId !== u.id).length;
                convs.push({
                    dossierId: d.id,
                    numero: d.numero,
                    autre: autre,
                    autreRole: (u.role === 'client') ? 'transitaire' : 'client',
                    dernierMessage: dernier || null,
                    nonLus: nonLus
                });
            });

            const liste = document.getElementById('liste-conversations');

            /* Sur telephone, la liste est le premier panneau : sans
               cette classe, elle reste masquee et l'utilisateur ne
               voit rien du tout. */
            if (!conversationActive) liste.classList.add('mobile-visible');

            if (convs.length === 0) {
                liste.innerHTML = '<div style="padding:var(--espace-xl); text-align:center; color:var(--gris-clair);"><p>Aucune conversation.</p><p style="font-size:.8rem; margin-top:8px;">Les conversations s\'ouvrent après acceptation d\'une demande par le transitaire.</p></div>';
                document.getElementById('fil-discussion').style.display = 'none';
                return;
            }

            liste.innerHTML = '';
            convs.forEach(c => {
                const nomAutre = c.autre
                    ? (c.autreRole === 'transitaire' ? (c.autre.societe || c.autre.nom) : (c.autre.nom || 'Client'))
                    : '—';
                const div = document.createElement('div');
                div.className = 'messagerie-conversation' + (conversationActive === c.dossierId ? ' active' : '');
                div.setAttribute('data-dossier', c.dossierId);
                div.innerHTML =
                    '<div class="messagerie-conv-tete">' +
                        '<span class="messagerie-conv-nom">' + nomAutre + '</span>' +
                        (c.nonLus > 0 ? '<span class="messagerie-conv-nonlu">' + c.nonLus + '</span>' : '') +
                    '</div>' +
                    '<div class="messagerie-conv-numero">' + c.numero + '</div>' +
                    '<div class="messagerie-conv-msg">' + (c.dernierMessage ? (c.dernierMessage.deId === u.id ? 'Vous : ' : '') + c.dernierMessage.texte : 'Aucun message') + '</div>';
                div.addEventListener('click', function () {
                    conversationActive = c.dossierId;
                    /* Deuxième panneau : le fil remplace la liste. */
                    liste.classList.remove('mobile-visible');
                    document.querySelectorAll('.messagerie-conversation').forEach(x => x.classList.remove('active'));
                    div.classList.add('active');
                    chargerFil(c.dossierId, nomAutre);
                });
                liste.appendChild(div);
            });

            // Activer le dossier en paramètre
            if (dossierParam) {
                const cible = liste.querySelector('[data-dossier="' + dossierParam + '"]');
                if (cible) cible.click();
            }
        }

        /* Sur telephone, le seul moyen de revenir a la liste des
           conversations : sans ce bouton, une fois le fil ouvert, il
           fallait recharger la page. Invisible sur grand ecran. */
        function boutonRetour() {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'messagerie-retour';
            b.textContent = '← Conversations';
            b.addEventListener('click', function () {
                conversationActive = null;
                document.getElementById('liste-conversations').classList.add('mobile-visible');
                document.getElementById('fil-discussion').style.display = 'none';
            });
            return b;
        }

        function chargerFil(dossierId, nomAutre) {
            const tete = document.getElementById('fil-tete');
            tete.innerHTML = '';
            tete.appendChild(boutonRetour());
            const infos = document.createElement('div');
            infos.innerHTML = '<strong style="color:var(--titre);">' + nomAutre + '</strong>' +
                '<a href="' + VYR.prefixe() + 'dossier.html?id=' + dossierId + '" style="margin-left:var(--espace-sm); font-size:.8rem; color:var(--cyan-texte);">Voir le dossier →</a>';
            tete.appendChild(infos);
            document.getElementById('fil-saisie').style.display = 'flex';

            function afficher() {
                const msgs = Api.listerMessages(dossierId, u.id, u.role);
                const fil = document.getElementById('fil-messages');
                fil.innerHTML = '';
                if (msgs.length === 0) {
                    fil.innerHTML = '<div style="text-align:center; color:var(--gris-clair); padding:var(--espace-xl);">Commencez la conversation.</div>';
                } else {
                    msgs.forEach(m => {
                        /* Le serveur renvoie deId (l'auteur), pas
                           deRole : comparer le rôle renvoyait toujours
                           faux et toutes les bulles partaient à gauche. */
                        const moi = m.deId === u.id;
                        const div = document.createElement('div');
                        div.className = 'bulle ' + (moi ? 'moi' : 'autre');
                        div.innerHTML = m.texte + '<div class="bulle-meta">' + m.creeLe.slice(11, 16) + (moi && m.lu ? ' ✓✓' : '') + '</div>';
                        fil.appendChild(div);
                    });
                }
                fil.scrollTop = fil.scrollHeight;
                Api.marquerLu(dossierId, u.id, u.role);
            }
            afficher();

            const input = document.getElementById('saisie-message');
            const btn = document.getElementById('btn-envoyer');

            /* Réponses types du transitaire : un clic remplit le champ,
               qu'il reste libre de modifier avant d'envoyer. Elles sont
               recréées à chaque conversation ouverte. */
            const anciennes = document.getElementById('reponses-types');
            if (anciennes) anciennes.remove();
            if (u.role === 'transitaire') {
                const modeles = [
                    'Bonjour, votre dossier est bien reçu. Je le vérifie et je reviens vers vous.',
                    'Merci de joindre la facture d\'achat et la pièce d\'identité du destinataire.',
                    'Votre dossier est en cours de dédouanement.',
                    'Le dédouanement est terminé : votre colis est prêt pour le retrait.',
                    'Je vous ai envoyé un devis : consultez votre dossier pour l\'accepter.'
                ];
                const barre = document.createElement('div');
                barre.id = 'reponses-types';
                barre.style.cssText = 'display:flex; gap:6px; overflow-x:auto; padding:6px 0;';
                modeles.forEach(function (texte) {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'badge';
                    b.style.cssText = 'cursor:pointer; white-space:nowrap; border:1px solid var(--bordure); background:var(--surface); color:var(--texte);';
                    b.textContent = texte.slice(0, 30) + '…';
                    b.title = texte;
                    b.addEventListener('click', function () {
                        input.value = texte;
                        input.focus();
                    });
                    barre.appendChild(b);
                });
                const saisie = document.getElementById('fil-saisie');
                saisie.parentNode.insertBefore(barre, saisie);
            }

            async function envoyer() {
                const texte = input.value.trim();
                if (!texte) return;
                btn.disabled = true;
                try {
                    await Api.envoyerMessage(dossierId, u.id, u.role, texte);
                    input.value = '';
                    afficher();
                    chargerConversations();
                    Auth.mettreAJourPastilles();
                } catch (err) {
                    /* Le texte reste dans le champ : on ne perd pas
                       ce que l'utilisateur a écrit parce que le
                       serveur a refusé. */
                    alert(err.message || 'Message non envoyé.');
                } finally {
                    btn.disabled = false;
                }
            }
            btn.onclick = envoyer;
            input.onkeydown = function (e) { if (e.key === 'Enter') envoyer(); };

            /* Sans aller chercher le neuf sur le serveur, ce
               balayage relisait un cache fige au chargement de la
               page : un message reçu n'arrivait jamais sans
               rechargement. On interroge donc le serveur. */
            let rafraichissementEnCours = false;
            async function rafraichir() {
                if (rafraichissementEnCours) return;
                if (document.hidden) return;
                rafraichissementEnCours = true;
                try {
                    const change = await Api.rafraichirMessagerie(dossierId);
                    if (change) {
                        afficher();
                        chargerConversations();
                        Auth.mettreAJourPastilles();
                    }
                } catch (e) { /* hors serveur : le cache local suffit */ }
                finally { rafraichissementEnCours = false; }
            }
            setInterval(rafraichir, 6000);
        }

        chargerConversations();
    });
})();
