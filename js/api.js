/* ============================================================
   VyRixcoli — api.js
   SEULE couche qui touche aux données.

   L'authentification passe par le serveur (inscription, connexion,
   déconnexion, mot de passe réellement vérifié). Le serveur place
   l'utilisateur connecté dans window.__VYR_SESSION__ au moment de
   renvoyer la page : utilisateurCourant() reste donc synchrone et
   aucune des 22 pages n'a eu besoin d'être modifiée.

   Les autres données (dossiers, messagerie, notifications, avis)
   sont ENCORE en localStorage : elles ne sont partagées qu'entre les
   pages du même navigateur. Passerelles prévues :
   Api.estSurServeur() indique si le serveur est là.
   ============================================================ */

const Api = (function () {'use strict';

    const PREFIXE = CONFIG.LS_PREFIXE;

    /* ---------- Stockage : localStorage avec repli mémoire ---------- */
    const _memoire = {};
    let stockageDisponible = true;

    try {
        const cle = PREFIXE + '_test';
        window.localStorage.setItem(cle, '1');
        window.localStorage.removeItem(cle);
    } catch (e) {
        stockageDisponible = false;
    }

    /* ---------- Données du serveur ----------

       Le serveur a placé les dossiers de l'utilisateur dans la page.
       On les lit ici, et uniquement si une session existe : sans elle
       le cache est vide et l'on retombe sur le stockage local. */

    function donneesServeur() {
        const s = window.__VYR_SESSION__;
        if (!s) return null;
        /* La forme est garantie : le cache peut être remanié par le
           front après une écriture, on ne veut pas qu'une clé manquante
           fasse planter une lecture. */
        if (!s.donnees) s.donnees = { dossiers: [], demandes: [] };
        if (!Array.isArray(s.donnees.dossiers)) s.donnees.dossiers = [];
        if (!Array.isArray(s.donnees.demandes)) s.donnees.demandes = [];
        if (!Array.isArray(s.donnees.notifications)) s.donnees.notifications = [];
        if (!Array.isArray(s.donnees.messages)) s.donnees.messages = [];
        if (!Array.isArray(s.donnees.conversations)) s.donnees.conversations = [];
        if (!Array.isArray(s.donnees.messagerie)) s.donnees.messagerie = [];
        /* Profils publics des transitaires vérifiés, injectés par le
           serveur : ils remplacent les comptes fictifs en mode serveur. */
        if (!Array.isArray(s.donnees.transitaires)) s.donnees.transitaires = [];
        if (!('monTransitaire' in s.donnees)) s.donnees.monTransitaire = null;
        return s.donnees;
    }

    function estConnecte() {
        return utilisateurInjecte() !== null;
    }

    /* Met à jour le cache après une écriture, pour que l'affichage
       qui suit soit immédiatement juste sans recharger la page. */
    function majCache(mutateur) {
        const d = donneesServeur();
        if (!d) return;
        try {
            mutateur(d);
        } catch (e) {
            /* Un cache mal remis ne doit pas faire echouer l'action
               qui vient de reussir cote serveur. */
            console.warn('[api] cache non mis a jour :', e.message);
        }
    }

    function lire(cle) {
        if (estConnecte() && (cle === 'dossiers' || cle === 'demandes')) {
            const d = donneesServeur();
            if (!d) return [];
            return d[cle === 'dossiers' ? 'dossiers' : 'demandes'] || [];
        }
        const k = PREFIXE + cle;
        if (stockageDisponible) {
            const v = window.localStorage.getItem(k);
            return v ? JSON.parse(v) : null;
        }
        return _memoire[k] || null;
    }

    function ecrire(cle, valeur) {
        const k = PREFIXE + cle;
        if (stockageDisponible) {
            try { window.localStorage.setItem(k, JSON.stringify(valeur)); return true; }
            catch (e) { /* repli mémoire */ }
        }
        _memoire[k] = valeur;
        return true;
    }

    function supprimer(cle) {
        const k = PREFIXE + cle;
        if (stockageDisponible) window.localStorage.removeItem(k);
        delete _memoire[k];
    }

    /* ---------- Serveur ---------- */

    /* Le serveur injecte l'utilisateur connecté dans chaque page.
       C'est lui, et non le navigateur, qui fait autorité : le client
       ne peut pas s'attribuer une session en modifiant son stockage. */
    function utilisateurInjecte() {
        const s = window.__VYR_SESSION__;
        return (s && s.utilisateur) ? s.utilisateur : null;
    }

    /* Vrai quand la page a été servie par notre serveur. En
       file:// il n'y en a pas : les fonctions d'authentification
       renvoyeront alors une erreur explicite plutôt que de
       laisser croire que la connexion a réussi. */
    function estSurServeur() {
        return /^https?:$/.test(location.protocol);
    }

    /* Au-dela, on abandonne l'appel plutot que de laisser un bouton
   bloque sans retour. 15 s : assez pour une connexion mobile lente,
   trop court pour qu'un utilisateur croie le site bloque. */
const DELAI_MAX_API_MS = 15000;

async function api(chemin, options) {
        const o = options || {};
        let reponse;

        /* Sans delai maximum, une connexion qui passe mais ne repond
           jamais laisse l'appelant bloque indefiniment : sur reseau
           mobile cela arrive souvent ( tunnel, Operators, coupure
           breve), et l'utilisateur voit un bouton qui ne reagit plus,
           sans aucun message. Le serveur a l'air simplement eteint.

           On abandonne donc au bout de 15 secondes. */
        const controleur = new AbortController();
        const minuteur = setTimeout(function () { controleur.abort(); }, DELAI_MAX_API_MS);

        try {
            reponse = await fetch(chemin, {
                method: o.methode || 'GET',
                headers: o.corps ? { 'Content-Type': 'application/json' } : {},
                body: o.corps ? JSON.stringify(o.corps) : undefined,
                credentials: 'same-origin',
                signal: controleur.signal
            });
        } catch (e) {
            /* Un delai depasse et un serveur arrete ne se ressemblent
               pas : le premier est souvent une coupure reseau de notre
               cote, le second une vraie panne. Le message doit le dire,
               sinon l'utilisateur conclut que le site est en panne. */
            if (controleur.signal.aborted) {
                throw new Error('Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.');
            }
            throw new Error('Serveur injoignable. Vérifiez que le serveur est démarré.');
        } finally {
            clearTimeout(minuteur);
        }
        let donnees = {};
        try { donnees = await reponse.json(); } catch (e) { /* réponse sans corps */ }
        if (!reponse.ok) {
            const err = new Error(donnees.erreur || ('Erreur ' + reponse.status));
            err.statut = reponse.status;
            throw err;
        }
        return donnees;
    }

    /* Mémorise l'utilisateur pour que les appels synchroniques
       qui suivent voient la bonne personne. */
    function definirSession(utilisateur) {
        /* On ne remplace que la partie « utilisateur » : le serveur a
           aussi placé les dossiers dans cet objet, et tout écraser ici
           viderait le cache juste après une connexion. */
        const precedent = window.__VYR_SESSION__ || {};
        window.__VYR_SESSION__ = {
            utilisateur: utilisateur || null,
            donnees: precedent.donnees || { dossiers: [], demandes: [] }
        };
        if (utilisateur) {
            ecrire('session', { id: utilisateur.id, role: utilisateur.role });
        } else {
            supprimer('session');
        }
    }

    /* Nom et role d'un correspondant, lus sur la liste injectee par
       le serveur. Renvoie null si le serveur n'en sait rien (version
       hors serveur), et l'appelant retombe alors sur le stockage local. */
    function nomCorrespondant(dossierId, autreId, role) {
        const d = donneesServeur();
        if (!d || !Array.isArray(d.messagerie)) return null;
        const c = d.messagerie.filter(function (x) { return x.dossierId === dossierId; })[0];
        if (!c || c.autreId !== autreId) return null;
        return { nom: c.autreNom, societe: c.autreRole === 'transitaire' ? c.autreNom : null };
    }

    /* ---------- Rafraichissement de la messagerie ---------- */

    /* Va chercher le neuf aupres du serveur et met le cache a jour.
       Renvoie true si quelque chose a reellement change : inutile de
       redessiner une page deja a jour. */
    async function rafraichirMessagerie(dossierId) {
        if (!estSurServeur() || !estConnecte()) return false;
        let changement = false;
        try {
            /* --- le fil du dossier ouvert --- */
            if (dossierId) {
                const r = await api('/api/dossiers/' + dossierId + '/messages');
                majCache(function (d) {
                    const connus = d.messages || [];
                    const memes = connus.filter(function (m) {
                        return r.messages.some(function (x) { return x.id === m.id; });
                    });
                    const ajout = r.messages.filter(function (x) {
                        return !memes.some(function (m) { return m.id === x.id; });
                    });
                    if (ajout.length !== 0) changement = true;
                    /* On garde l'ordre du serveur, mais on ne jette pas
                       ce qu'on a dejaLu : y compris le drapeau « lu »,
                       que le serveur renvoie a jour de toute facon. */
                    d.messages = memes.map(function (m) {
                        const frais = r.messages.filter(function (x) { return x.id === m.id; })[0];
                        return Object.assign({}, frais, m, { lu: frais.lu });
                    }).concat(ajout);
                });
            }

            /* --- la liste des conversations --- */
            const c = await api('/api/messagerie');

            /* --- les dossiers ---
               Une demande peut avoir ete acceptee pendant que la page
               etait ouverte. Sans ce rafraichissement, le cache gardait
               demandeActiveId perime et la conversation restait verrouillee
               chez le client alors que le serveur l'avait ouverte. */
            const u = utilisateurInjecte();
            if (u) {
                const duServeur = c.conversations.map(function (x) { return x.dossierId; }).sort().join(',');
                const duCache = listerDossiers(u.role, u.id)
                    .filter(function (d) {
                        return d.statut !== 'brouillon' && d.demandeActiveId === null && d.transitaireId;
                    })
                    .map(function (d) { return d.id; }).sort().join(',');
                if (duServeur !== duCache) {
                    const dd = await api('/api/dossiers');
                    majCache(function (d) { d.dossiers = dd.dossiers; });
                    changement = true;
                }
            }

            majCache(function (d) {
                /* On ne jette pas les identifiants connus : les messages
                   y sont rattaches par eux. */
                const connues = d.conversations || [];
                d.conversations = c.conversations.map(function (x) {
                    const deja = connues.filter(function (k) { return k.dossierId === x.dossierId; })[0];
                    return {
                        id: x.conversationId || (deja ? deja.id : null),
                        dossierId: x.dossierId,
                        aId: deja ? deja.aId : null,
                        bId: deja ? deja.bId : null,
                        majLe: x.dernierMessage ? x.dernierMessage.creeLe : (deja ? deja.majLe : null)
                    };
                });
            });

            return changement;
        } catch (e) { return false; }
    }

    /* ---------- Mot de passe ---------- */

    async function changerMotDePasse(ancien, nouveau) {
        if (!estSurServeur() || !estConnecte()) {
            throw new Error('Le changement de mot de passe nécessite le serveur.');
        }
        /* Le serveur ferme toutes les sessions, celle-ci comprise :
           on ne garde rien en mémoire, sinon l'interface afficherait
           encore un état connecté qui n'existe plus. */
        const r = await api('/api/mot-de-passe/changer', {
            methode: 'POST', corps: { ancien: ancien, nouveau: nouveau }
        });
        definirSession(null);
        return r;
    }

    /* ---------- Téléversement de fichiers ---------- */

    /* Contrairement à api(), on ne peut pas envoyer du JSON : le
       navigateur doit transmettre le fichier lui-même en
       multipart/form-data, sinon il part en texte et le serveur ne
       reçoit rien. D'où une fonction séparée. */
    async function envoyerFichier(chemin, formData) {
        let reponse;
        try {
            reponse = await fetch(chemin, { method: 'POST', body: formData, credentials: 'same-origin' });
        } catch (e) {
            throw new Error('Serveur injoignable.');
        }
        let donnees = {};
        try { donnees = await reponse.json(); } catch (e) { /* pas de corps */ }
        if (!reponse.ok) throw new Error(donnees.erreur || ('Erreur ' + reponse.status));
        return donnees;
    }

    /* Une pièce à la fois : si la troisième est refusée, les deux
       premières sont déjà arrivées et le dossier reste cohérent. */
    async function envoyerDocuments(dossierId, fichiers) {
        if (!estSurServeur() || !estConnecte()) return [];
        const envoyes = [];
        for (const item of fichiers) {
            const fd = new FormData();
            fd.append('fichier', item.fichier, item.fichier.name);
            fd.append('type', item.nom || '');
            const r = await envoyerFichier('/api/dossiers/' + dossierId + '/documents', fd);
            envoyes.push(r.document);
            majCache(d => {
                const i = d.dossiers.findIndex(x => x.id === dossierId);
                if (i >= 0) {
                    d.dossiers[i].documents = d.dossiers[i].documents || [];
                    d.dossiers[i].documents.push(r.document);
                }
            });
        }
        return envoyes;
    }

    async function supprimerDocument(id) {
        if (!estSurServeur() || !estConnecte()) return null;
        const r = await api('/api/documents/' + id, { methode: 'DELETE' });
        majCache(d => {
            d.dossiers.forEach(x => {
                if (x.documents) x.documents = x.documents.filter(doc => doc.id !== id);
            });
        });
        return r;
    }

    /* ---------- Utilitaires ---------- */
    function nouvelId() {
        return 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    function nouveauNumero(prefixe) {
        const d = new Date();
        const annee = d.getFullYear();
        const seq = Math.floor(Math.random() * 9000) + 1000;
        return (prefixe || 'VYX') + '-' + annee + '-' + seq;
    }

    /* Ajoute n jours à une date et renvoie la date au format AAAA-MM-JJ.
       Les subscription sont stockées en date ISO, pas en timestamp :
       on travaille donc sur une date calendaire. */
    function ajouterJours(base, n) {
        const d = new Date(base.getTime());
        d.setDate(d.getDate() + n);
        return d.toISOString().slice(0, 10);
    }

    function aujourdhui() {
        return new Date().toISOString().slice(0, 10);
    }

    function maintenantISO() {
        return new Date().toISOString();
    }

    /* ============================================================
       AUTHENTIFICATION (démonstration : aucun mot de passe stocké)
       ============================================================ */

    /* ---------- Authentification (serveur) ---------- */

    async function inscrire(donnees) {
        if (!estSurServeur()) {
            throw new Error('Inscription impossible hors du serveur. Démarrez serveur/server.js.');
        }
        const r = await api('/api/inscription', {
            methode: 'POST',
            corps: {
                role: donnees.role,
                nom: donnees.nom,
                email: donnees.email,
                motDePasse: donnees.motDePasse || donnees.mdp,
                telephone: donnees.telephone,
                pays: donnees.pays,
                societe: donnees.societe,
                registre: donnees.registre,
                paysCouverts: donnees.paysCouverts,
                modes: donnees.modes,
                typesColis: donnees.typesColis,
                specialites: donnees.specialites
            }
        });
        /* On conserve la copie locale pour que le reste de la
           démo (dossiers, messagerie) continue de fonctionner. */
        const inscrits = lire('utilisateurs') || [];
        inscrits.push(Object.assign({}, r.utilisateur, { _transitaire: donnees._transitaire }));
        ecrire('utilisateurs', inscrits);
        definirSession(r.utilisateur);
        return r.utilisateur;
    }

    async function connecter(email, motDePasse) {
        if (!estSurServeur()) {
            throw new Error('Connexion impossible hors du serveur. Démarrez serveur/server.js.');
        }
        const r = await api('/api/connexion', {
            methode: 'POST',
            corps: { email: email, motDePasse: motDePasse }
        });
        const inscrits = lire('utilisateurs') || [];
        if (!inscrits.some(x => x.id === r.utilisateur.id)) inscrits.push(r.utilisateur);
        ecrire('utilisateurs', inscrits);
        definirSession(r.utilisateur);
        return r.utilisateur;
    }

    function deconnecter() {
        definirSession(null);
        if (estSurServeur()) {
            api('/api/deconnexion', { methode: 'POST', corps: {} })
                .catch(function () { /* la session locale est déjà fermée */ });
        }
    }

    /* Synchrone : le serveur a déjà mis la réponse dans la page. */
    function utilisateurCourant() {
        /* Sur notre serveur, la session injectee fait foi — et elle seule.
           Avant, le repli sur le stockage local s'appliquait aussi : apres
           une expiration de session ou un changement de mot de passe (qui
           ferme toutes les sessions), l'interface continuait d'afficher
           l'utilisateur connecte alors que le serveur repondait 401 a
           tout. L'ecran disait une chose, la donnee une autre. */
        if (estSurServeur()) return utilisateurInjecte();

        /* RepliReserve a la version hors serveur (file://), ou aucune
           session injectee n'existe. */
        const s = lire('session');
        if (!s) return null;
        const inscrits = lire('utilisateurs') || [];
        return inscrits.find(x => x.id === s.id) || null;
    }

    /* ============================================================
       TRANSITAIRES
       ============================================================ */

    /* Un transitaire inscrit a deux lots de données : celles de son compte
       (nom, e-mail, abonnement) et celles de son activité (société,
       registre, pays couverts...). L'inscription range le second lot dans
       `_transitaire`, alors que tout le reste du code lit les propriétés
       à plat (t.societe, t.abonnement...). Cette fonction aplatit les deux.

       C'est ici que naissait un bug : `_transitaireComplet` retournait
       l'objet sans rien fusionner. Un transitaire récemment inscrit
       n'avait donc ni société, ni pays couverts, ni abonnement visible :
       il était invisible pour les clients et considéré comme non payant
       dès la seconde. */
    function _transitaireComplet(t) {
        if (!t) return t;
        if (!t._transitaire) return t;
        /* Les clés du compte priment : c'est là que vit l'abonnement,
           y compris après un paiement. */
        return Object.assign({}, t._transitaire, t);
    }

    function listerTransitaires() {
        /* Sur le serveur, la source est la base : les ids fictifs
           demo-trans-1/2/3 n'existent pas côté serveur et faisaient
           échouer la désignation avec « Transitaire introuvable ». */
        const surServeur = estSurServeur();
        const srv = donneesServeur();
        const inscrits = surServeur
            ? ((srv && srv.transitaires) || [])
            : (lire('utilisateurs') || []).filter(u => u.role === 'transitaire').map(_transitaireComplet);
        const demos = surServeur ? [] : CONFIG.COMPTES_DEMO.transitaires;
        const tous = inscrits.concat(demos);

        /* Le transitaire connecté voit aussi sa propre fiche complète,
           avec son abonnement, quelle que soit la source de la liste. */
        const moi = srv && srv.monTransitaire;
        if (moi) {
            const i = tous.findIndex(t => t.id === moi.id);
            if (i >= 0) tous[i] = Object.assign({}, tous[i], moi);
            else tous.unshift(Object.assign({}, { id: moi.id }, moi));
        }
        return tous;
    }

    function listerUtilisateurs() {
        return lire('utilisateurs') || [];
    }

    function listerDemandes(dossierId) {
        const demandes = lire('demandes') || [];
        if (dossierId) return demandes.filter(dm => dm.dossierId === dossierId);
        return demandes;
    }

    /* Transitaires compatibles avec un dossier : pays destination, mode, type colis,
       vérification faite ET abonnement en règle. Un transitaire en essai
       (délai de paiement non expiré) est considéré comme en règle : pendant
       son mois offert il doit apparaître normalement pour les clients. */
    function listerTransitairesCompatibles(criteres) {
        return listerTransitaires().filter(t => {
            if (t.statutVerification !== 'verifie') return false;
            if (!abonnementEnRegle(statutAbonnement(t.id))) return false;
            if (criteres.paysDestination && t.paysCouverts && !t.paysCouverts.includes(criteres.paysDestination)) return false;
            if (criteres.modeTransport && t.modes && !t.modes.includes(criteres.modeTransport)) return false;
            if (criteres.typeColis && t.typesColis && !t.typesColis.includes(criteres.typeColis)) return false;
            return true;
        });
    }

    function transitaireParId(id) {
        return listerTransitaires().find(t => t.id === id) || null;
    }

    /* ============================================================
       DOSSIERS
       ============================================================ */

    async function creerDossier(donnees) {
        if (estSurServeur() && estConnecte()) {
            const r = await api('/api/dossiers', { methode: 'POST', corps: donnees });
            majCache(d => { d.dossiers.unshift(r.dossier); });
            return r.dossier;
        }
        const dossier = {
            id: nouvelId(),
            numero: nouveauNumero('VYX'),
            clientId: donnees.clientId,
            transitaireId: donnees.transitaireId || null,
            colis: donnees.colis,
            coordonnees: donnees.coordonnees || {},
            documents: donnees.documents || [],
            statut: donnees.transitaireId ? 'envoye' : 'brouillon',
            historique: [{ date: maintenantISO(), auteur: 'client', texte: 'Dossier créé' }],
            creeLe: maintenantISO(),
            avis: null // rempli après livraison
        };
        const dossiers = lire('dossiers') || [];
        dossiers.push(dossier);
        ecrire('dossiers', dossiers);
        return dossier;
    }

    async function modifierDossier(id, modifications) {
        if (estSurServeur() && estConnecte()) {
            const r = await api('/api/dossiers/' + id, { methode: 'PATCH', corps: modifications });
            majCache(d => {
                const i = d.dossiers.findIndex(x => x.id === id);
                if (i >= 0) d.dossiers[i] = r.dossier;
            });
            return r.dossier;
        }
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === id);
        if (!d) return null;
        Object.assign(d, modifications);
        ecrire('dossiers', dossiers);
        return d;
    }

    function ajouterDocument(idDossier, doc) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === idDossier);
        if (!d) return null;
        d.documents = d.documents || [];
        d.documents.push({
            id: nouvelId(),
            nom: doc.nom,
            type: doc.type,
            taille: doc.taille,
            format: doc.format,
            obligatoire: doc.obligatoire,
            creeLe: maintenantISO()
        });
        ecrire('dossiers', dossiers);
        return d;
    }

    /* Version locale (hors serveur) : elle ne doit PAS s'appeler
       supprimerDocument, sinon elle écrase la version serveur du
       même nom et l'appel DELETE n'est jamais émis. */
    function supprimerDocumentLocal(idDossier, idDocument) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === idDossier);
        if (!d) return null;
        d.documents = (d.documents || []).filter(doc => doc.id !== idDocument);
        ecrire('dossiers', dossiers);
        return d;
    }

    function listerDossiers(role, userId) {
        const dossiers = lire('dossiers') || [];
        if (role === 'client') return dossiers.filter(d => d.clientId === userId);
        if (role === 'transitaire') return dossiers.filter(d => d.transitaireId === userId);
        return dossiers;
    }

    function dossierParId(id, userId, role) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === id);
        if (!d) return null;
        // Isolement : un client ne voit que ses dossiers, un transitaire que les siens
        if (role === 'client' && d.clientId !== userId) return null;
        if (role === 'transitaire' && d.transitaireId !== userId) return null;
        return d;
    }

    async function changerStatut(idDossier, nouveauStatut, auteur, commentaire, role) {
        if (estSurServeur() && estConnecte()) {
            const actuel = dossierParId(idDossier, null, null);
            const historique = (actuel && actuel.historique ? actuel.historique.slice() : []);
            historique.push({ date: new Date().toISOString(), auteur: auteur, texte: commentaire || nouveauStatut });
            const r = await api('/api/dossiers/' + idDossier, {
                methode: 'PATCH', corps: { statut: nouveauStatut, historique: historique }
            });
            majCache(d => {
                const i = d.dossiers.findIndex(x => x.id === idDossier);
                if (i >= 0) d.dossiers[i] = Object.assign(d.dossiers[i], r.dossier);
            });
            return r.dossier;
        }
        return changerStatutLocal(idDossier, nouveauStatut, auteur, commentaire, role);
    }

    function changerStatutLocal(idDossier, nouveauStatut, auteur, commentaire, role) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === idDossier);
        if (!d) return null;
        d.statut = nouveauStatut;
        d.historique = d.historique || [];
        d.historique.push({ date: maintenantISO(), auteur: role + ':' + auteur, texte: commentaire || 'Statut → ' + nouveauStatut });
        ecrire('dossiers', dossiers);
        // Notification pour l'autre partie
        const destinataireId = (role === 'client') ? d.transitaireId : d.clientId;
        const destinataireRole = (role === 'client') ? 'transitaire' : 'client';
        if (destinataireId) {
            creerNotification({
                userId: destinataireId,
                type: 'statut',
                texte: 'Dossier ' + d.numero + ' : ' + (commentaire || nouveauStatut),
                lien: (destinataireRole === 'client') ? 'dossier.html?id=' + d.id : 'dossiers-recus.html?id=' + d.id
            });
        }
        return d;
    }

    /* ============================================================
       FAVORIS
       ============================================================ */

    function ajouterFavori(clientId, transitaireId) {
        let favs = lire('favoris') || [];
        if (!favs.some(f => f.clientId === clientId && f.transitaireId === transitaireId)) {
            favs.push({ clientId, transitaireId });
            ecrire('favoris', favs);
        }
        return true;
    }

    function retirerFavori(clientId, transitaireId) {
        let favs = lire('favoris') || [];
        favs = favs.filter(f => !(f.clientId === clientId && f.transitaireId === transitaireId));
        ecrire('favoris', favs);
        return true;
    }

    function estFavori(clientId, transitaireId) {
        const favs = lire('favoris') || [];
        return favs.some(f => f.clientId === clientId && f.transitaireId === transitaireId);
    }

    function listerFavoris(clientId) {
        const favs = lire('favoris') || [];
        return favs.filter(f => f.clientId === clientId).map(f => transitaireParId(f.transitaireId)).filter(Boolean);
    }

    /* ============================================================
    MESSAGERIE
    ------------------------------------------------------------
    Sur le serveur, les conversations et les messages sont dans la
    page. On lit donc le cache, ce qui garde ces fonctions
    synchrones et messagerie.js intact.
    ============================================================ */

    function messagesServeur() {
        const d = donneesServeur();
        return d && Array.isArray(d.messages) ? d : null;
    }

    async function envoyerMessage(dossierId, deId, deRole, texte, pieceJointe) {
        if (estSurServeur() && estConnecte()) {
            const r = await api('/api/dossiers/' + dossierId + '/messages', {
                methode: 'POST', corps: { texte: texte }
            });
            majCache(function (d) {
                d.messages = d.messages || [];
                d.messages.push(r.message);
                const i = (d.conversations || []).findIndex(function (c) { return c.dossierId === dossierId; });
                if (i >= 0) {
                    d.conversations[i].majLe = r.message.creeLe;
                } else {
                    /* Premier message de cette conversation : elle n'existait
                       pas encore dans le cache. Sans elle, listerMessages()
                       ne pouvait pas rattacher le message au dossier et le
                       fil s'affichait vide juste apres l'envoi. */
                    d.conversations = d.conversations || [];
                    d.conversations.push({
                        id: r.message.conversationId,
                        dossierId: dossierId,
                        aId: null,
                        bId: null,
                        majLe: r.message.creeLe
                    });
                }
            });
            return r.message;
        }
        return envoyerMessageLocal(dossierId, deId, deRole, texte, pieceJointe);
    }

    function envoyerMessageLocal(dossierId, deId, deRole, texte, pieceJointe) {
        const msg = {
            id: nouvelId(),
            dossierId,
            deId,
            deRole,
            texte,
            pieceJointe: pieceJointe || null,
            creeLe: maintenantISO(),
            lu: false
        };
        const msgs = lire('messages') || [];
        msgs.push(msg);
        ecrire('messages', msgs);

        // Notification pour l'autre partie
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dossierId);
        if (d) {
            const destinataireId = (deRole === 'client') ? d.transitaireId : d.clientId;
            const destinataireRole = (deRole === 'client') ? 'transitaire' : 'client';
            if (destinataireId) {
                creerNotification({
                    userId: destinataireId,
                    type: 'message',
                    texte: 'Nouveau message sur le dossier ' + d.numero,
                    lien: 'messagerie.html?dossier=' + dossierId
                });
            }
        }
        return msg;
    }

    function listerConversations(userId, role) {
        const srv = messagesServeur();
        if (srv) {
            /* Meme regle que messagerie.js : une conversation n'existe
               qu'une fois la demande acceptee. Sans ce filtre, la cloche
               et le tableau de bord annoncaient des conversations qui
               ne pouvaient pas encore etre ouvertes. */
            return listerDossiers(role, userId)
                .filter(function (d) {
                    return d.statut !== 'brouillon' && d.demandeActiveId === null && d.transitaireId;
                })
                .map(function (d) {
                const msgs = listerMessages(d.id, userId, role);
                const autreId = (role === 'client') ? d.transitaireId : d.clientId;
                return {
                    dossierId: d.id,
                    numero: d.numero,
                    autre: (role === 'client') ? transitaireParId(autreId)
                                                  : (lire('utilisateurs') || []).find(function (u) { return u.id === autreId; }),
                    autreRole: (role === 'client') ? 'transitaire' : 'client',
                    dernierMessage: msgs.length ? msgs[msgs.length - 1] : null,
                    nonLus: msgs.filter(function (m) { return !m.lu && m.deId !== userId; }).length
                };
                }).sort(function (x, y) {
                    const dx = x.dernierMessage ? x.dernierMessage.creeLe : '';
                    const dy = y.dernierMessage ? y.dernierMessage.creeLe : '';
                    return dy.localeCompare(dx);
                });
        }
        const msgs = lire('messages') || [];
        const dossiers = lire('dossiers') || [];
        // Dossiers concernés par cet utilisateur
        const dossiersConcernes = dossiers.filter(d =>
            (role === 'client' && d.clientId === userId) ||
            (role === 'transitaire' && d.transitaireId === userId)
        );
        const conversations = [];
        dossiersConcernes.forEach(d => {
            const messagesDossier = msgs.filter(m => m.dossierId === d.id);
            const autreId = (role === 'client') ? d.transitaireId : d.clientId;
            const autre = (role === 'client') ? transitaireParId(autreId) : (lire('utilisateurs') || []).find(u => u.id === autreId);
            const dernier = messagesDossier[messagesDossier.length - 1];
            const nonLus = messagesDossier.filter(m => !m.lu && m.deRole !== role).length;
            conversations.push({
                dossierId: d.id,
                numero: d.numero,
                autre: autre,
                autreRole: (role === 'client') ? 'transitaire' : 'client',
                dernierMessage: dernier || null,
                nonLus: nonLus
            });
        });
        return conversations;
    }

    function listerMessages(dossierId, userId, role) {
        const srv = messagesServeur();
        if (srv) {
            /* L'isolation est revérifiée ici aussi : le cache
               n'appartient qu'a un seul utilisateur, mais on ne
               fait pas confiance a l'appelant pour autant. */
            const d = dossierParId(dossierId, userId, role);
            if (!d) return [];
            const ids = new Set((srv.conversations || [])
                .filter(c => c.dossierId === dossierId).map(c => c.id));
            return srv.messages
                .filter(m => ids.has(m.conversationId))
                .sort(function (a, b) {
                    if (a.creeLe !== b.creeLe) return a.creeLe.localeCompare(b.creeLe);
                    /* Deux messages partis dans la meme seconde : le
                       rang d'insertion sert de departage. */
                    return (a.seq || 0) - (b.seq || 0);
                });
        }
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dossierId);
        if (!d) return [];
        // Isolement : vérifier que l'utilisateur concerne ce dossier
        if ((role === 'client' && d.clientId !== userId) || (role === 'transitaire' && d.transitaireId !== userId)) return [];
        const msgs = lire('messages') || [];
        return msgs.filter(m => m.dossierId === dossierId).sort((a, b) => a.creeLe.localeCompare(b.creeLe));
    }

    function marquerLu(dossierId, userId, role) {
        if (estSurServeur() && estConnecte()) {
            majCache(function (d) {
                (d.messages || []).forEach(function (m) {
                    if (m.dossierId === dossierId && m.deId !== userId) m.lu = true;
                });
            });
            api('/api/dossiers/' + dossierId + '/messages/lues', { methode: 'POST', corps: {} })
                .catch(function () { /* l'affichage reste correct */ });
            return;
        }
        const msgs = lire('messages') || [];
        let modifie = false;
        msgs.forEach(m => {
            if (m.dossierId === dossierId && m.deRole !== role && !m.lu) {
                m.lu = true;
                modifie = true;
            }
        });
        if (modifie) ecrire('messages', msgs);
    }

    /* ============================================================
       NOTIFICATIONS
       ============================================================ */

    function creerNotification(n) {
        const notif = {
            id: nouvelId(),
            userId: n.userId,
            type: n.type || 'info',
            texte: n.texte,
            lien: n.lien || null,
            lu: false,
            creeLe: maintenantISO()
        };
        const notifs = lire('notifications') || [];
        notifs.push(notif);
        ecrire('notifications', notifs);
        return notif;
    }

    /* Notifications fournies par le serveur dans la page. Renvoie
       null quand on est hors serveur, pour que le repli local
       prenne le relais. */
    function notificationsServeur() {
        const d = donneesServeur();
        return d && Array.isArray(d.notifications) ? d.notifications : null;
    }

    function listerNotifications(userId) {
        /* Sur le serveur, les notifications sont déjà dans la page. */
        const srv = notificationsServeur();
        if (srv) return srv;
        const notifs = lire('notifications') || [];
        return notifs.filter(n => n.userId === userId).sort((a, b) => b.creeLe.localeCompare(a.creeLe));
    }

    function notificationsNonLues(userId) {
        const srv = notificationsServeur();
        if (srv) return srv.filter(n => !n.lu).length;
        return listerNotifications(userId).filter(n => !n.lu).length;
    }

    function marquerNotificationLue(id) {
        if (estSurServeur() && estConnecte()) {
            majCache(d => {
                const n = (d.notifications || []).find(x => x.id === id);
                if (n) n.lu = true;
            });
            api('/api/notifications/' + id + '/lue', { methode: 'POST', corps: {} }).catch(function () {});
        }
        const notifs = lire('notifications') || [];
        const n = notifs.find(x => x.id === id);
        if (n) { n.lu = true; ecrire('notifications', notifs); }
    }

    function marquerToutLu(userId) {
        if (estSurServeur() && estConnecte()) {
            majCache(d => { (d.notifications || []).forEach(n => { n.lu = true; }); });
            api('/api/notifications/tout-lues', { methode: 'POST', corps: {} }).catch(function () {});
        }
        const notifs = lire('notifications') || [];
        notifs.forEach(n => { if (n.userId === userId) n.lu = true; });
        ecrire('notifications', notifs);
    }

    /* ============================================================
       AVIS / RÉPUTATION
       ============================================================ */

    function noterTransitaire(dossierId, clientId, transitaireId, etoiles, commentaire) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dossierId);
        if (!d) return { erreur: 'Dossier introuvable' };
        // Une seule note par dossier, uniquement par le client concerné
        if (d.clientId !== clientId) return { erreur: 'Non autorisé' };
        if (d.transitaireId !== transitaireId) return { erreur: 'Transitaire non concerné' };
        if (d.statut !== 'livre') return { erreur: 'Dossier non livré' };
        if (d.avis) return { erreur: 'Déjà noté' };

        const avis = {
            id: nouvelId(),
            dossierId,
            clientId,
            transitaireId,
            etoiles,
            commentaire: commentaire || '',
            creeLe: maintenantISO()
        };
        d.avis = avis;
        ecrire('dossiers', dossiers);

        // Recalcul de la moyenne
        const tousLesDossiers = lire('dossiers') || [];
        const avisCeTransitaire = tousLesDossiers.filter(x => x.transitaireId === transitaireId && x.avis);
        const somme = avisCeTransitaire.reduce((acc, x) => acc + x.avis.etoiles, 0);
        const moyenne = avisCeTransitaire.length ? Math.round((somme / avisCeTransitaire.length) * 10) / 10 : 0;

        // Mettre à jour le transitaire (démo ou inscrit)
        const inscrits = lire('utilisateurs') || [];
        const t = inscrits.find(u => u.id === transitaireId);
        if (t) {
            t.noteMoyenne = moyenne;
            t.nombreAvis = avisCeTransitaire.length;
            ecrire('utilisateurs', inscrits);
        }

        // Notification au transitaire
        creerNotification({
            userId: transitaireId,
            type: 'avis',
            texte: 'Nouvel avis sur le dossier ' + d.numero + ' : ' + etoiles + ' étoile(s)',
            lien: 'profil-transitaire.html?id=' + transitaireId
        });

        return { ok: true, avis, moyenne };
    }

    function listerAvisTransitaire(transitaireId) {
        const dossiers = lire('dossiers') || [];
        return dossiers.filter(d => d.transitaireId === transitaireId && d.avis).map(d => d.avis);
    }

    /* ============================================================
       ABONNEMENT (paiement SIMULÉ)
       ============================================================ */

    function souscrireAbonnement(transitaireId) {
        // Paiement simulé — couche à remplacer par un vrai prestataire (Mobile Money via agrégateur).
        const inscrits = lire('utilisateurs') || [];
        const t = inscrits.find(u => u.id === transitaireId);
        if (!t) return null;
        const debut = new Date();
        const fin = new Date();
        fin.setMonth(fin.getMonth() + 1);
        t.abonnement = {
            statut: 'actif',
            debut: debut.toISOString().slice(0, 10),
            fin: fin.toISOString().slice(0, 10)
        };
        ecrire('utilisateurs', inscrits);

        // Historique de paiement
        const paiements = lire('paiements') || [];
        paiements.push({
            id: nouvelId(),
            transitaireId,
            montant: CONFIG.PRIX_ABONNEMENT_MENSUEL,
            devise: CONFIG.DEVISE,
            date: maintenantISO(),
            mode: 'démonstration'
        });
        ecrire('paiements', paiements);

        creerNotification({
            userId: transitaireId,
            type: 'abonnement',
            texte: 'Abonnement actif jusqu\'au ' + t.abonnement.fin,
            lien: 'abonnement.html'
        });
        return t;
    }

    function renouvelerAbonnement(transitaireId) {
        return souscrireAbonnement(transitaireId);
    }

    /* ========== ESSAI GRATUIT ==========
       Un transitaire inscrit ne paie pas immédiatement : il a
       DELAI_PAIEMENT_JOURS jours pour souscrire. Pendant ce délai son
       abonnement porte le statut « essai » et il est traité comme un
       abonné (visible par les clients, habilité à recevoir des dossiers).
       Passé le délai sans paiement, le statut devient « suspendu » : il
       garde son espace et ses dossiers en cours, mais ne reçoit plus rien.
       ============================================================ */

    /* Nombre de jours entiers avant l'échéance (négatif si dépassée).
       On prend la fin de journée comme borne : un essai de 30 jours
       ouvert aujourd'hui se termine bien dans 30 jours, pas 31. */
    function joursAvantEcheance(fin) {
        if (!fin) return null;
        const ms = new Date(fin + 'T23:59:59') - new Date();
        return Math.floor(ms / 86400000);
    }

    /* Le compte est-il « en règle » ? Un essai non échu compte.
       Pendant la période d'accès gratuit décidée par le serveur,
       tout compte est en règle, même si son essai est échu. */
    function abonnementEnRegle(ab) {
        if (!ab) return false;
        if (ab.accesGratuit) return true;
        return ab.statut === 'actif' || ab.statut === 'essai';
    }

    /* ---------- Libelle lisible d'un statut ---------- */

    /* Ce sont des cles de base de donnees : jamais affichees telles
       quelles a l'utilisateur. « aucun » donnerait « Votre compte est
       aucun », et « expire » laisserait un mot anglais dans l'interface. */
    const LIBELLE_STATUT_ABONNEMENT = {
        aucun: 'sans abonnement',
        essai: "en période d'essai",
        actif: 'actif',
        expire: 'expiré',
        suspendu: 'suspendu'
    };

    function libelleStatutAbonnement(statut) {
        return LIBELLE_STATUT_ABONNEMENT[statut] || statut;
    }

    /* ---------- Libelle lisible d'un statut ---------- */

    /* Ce sont des cles de base de donnees : jamais affichees telles
       quelles a l'utilisateur. « aucun » donnerait « Votre compte est
       aucun », et « expire » laisserait un mot anglais dans l'interface. */
    function libelleStatutAbonnement(statut) {
        return LIBELLE_STATUT_ABONNEMENT[statut] || statut;
    }

    function statutAbonnement(transitaireId) {
        const t = transitaireParId(transitaireId);
        if (!t || !t.abonnement) return { statut: 'aucun', joursRestants: 0 };

        const ab = t.abonnement;
        const ecart = joursAvantEcheance(ab.fin);
        /* Accès gratuit : on garde le statut réel pour l'information,
           mais le compte reste en règle (abonnementEnRegle). */
        const gratuit = { accesGratuit: !!ab.accesGratuit, jusquAu: ab.jusquAu || null };

        if (ab.statut === 'essai' && ab.fin && ecart < 0) {
            /* Délai dépassé sans paiement : compte suspendu. On renvoie
               l'échéance pour que l'interface affiche le retard. */
            return Object.assign({ statut: 'suspendu', debut: ab.debut, fin: ab.fin,
                     joursRetard: -ecart }, gratuit);
        }
        if (ab.statut === 'actif' && ab.fin && ecart < 0) {
            return Object.assign({ statut: 'expire', debut: ab.debut, fin: ab.fin,
                     joursRetard: -ecart }, gratuit);
        }
        /* aborté jusqu'au statut « essai » inclus : le compte est en règle */
        return Object.assign({ debut: ab.debut, fin: ab.fin, statut: ab.statut,
                 joursRestants: ecart === null ? null : Math.max(0, ecart) }, gratuit);
    }

    function historiquePaiements(transitaireId) {
        const paiements = lire('paiements') || [];
        return paiements.filter(p => p.transitaireId === transitaireId).sort((a, b) => b.date.localeCompare(a.date));
    }

    /* ============================================================
       DEMANDES (client → transitaire)
       ============================================================ */

    /* Version expurgée d'un dossier pour le transitaire :
       AUCUNE donnée d'identité ni document tant que la demande n'est pas acceptée. */
    function getDossierPourTransitaire(dossierId, transitaireId) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dossierId);
        if (!d) return null;
        // Vérifier que le transitaire est bien le destinataire
        if (d.transitaireId !== transitaireId) return null;

        // Chercher la demande active
        const demandes = lire('demandes') || [];
        const demande = demandes.find(dm => dm.dossierId === dossierId && dm.transitaireId === transitaireId);
        const acceptee = demande && demande.statut === 'acceptee';

        if (!acceptee) {
            // Version expurgée : informations générales uniquement
            return {
                id: d.id,
                numero: d.numero,
                typeColis: d.colis ? d.colis.type : null,
                description: d.colis ? d.colis.description : '',
                paysOrigine: d.colis ? d.colis.paysOrigine : null,
                paysDestination: d.colis ? d.colis.paysDestination : null,
                modeTransport: d.colis ? d.colis.modeTransport : null,
                poids: d.colis ? d.colis.poids : null,
                valeur: d.colis ? d.colis.valeur : null,
                devise: d.colis ? d.colis.devise : null,
                statut: d.statut,
                // PAS de coordonnees, PAS de documents, PAS d'identité
                _expurge: true,
                _demande: demande || null
            };
        }

        // Version complète après acceptation
        return d;
    }

    async function creerDemandeServeur(dossierId, transitaireId) {
        const r = await api('/api/dossiers/' + dossierId + '/demandes', {
            methode: 'POST', corps: { transitaireId: transitaireId }
        });
        majCache(d => {
            d.demandes.unshift(r.demande);
            const i = d.dossiers.findIndex(x => x.id === dossierId);
            if (i >= 0) d.dossiers[i] = r.dossier;
        });
        return r.demande;
    }

    async function creerDemande(dossierId, transitaireId) {
        if (estSurServeur() && estConnecte()) return creerDemandeServeur(dossierId, transitaireId);
        return creerDemandeLocal(dossierId, transitaireId);
    }

    function creerDemandeLocal(dossierId, transitaireId) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dossierId);
        if (!d) return { erreur: 'Dossier introuvable' };
        if (d.clientId !== (utilisateurCourant() || {}).id) return { erreur: 'Non autorisé' };

        // Vérifier qu'il n'y a pas déjà une demande active pour ce dossier
        const demandes = lire('demandes') || [];
        const existante = demandes.find(dm => dm.dossierId === dossierId && dm.statut === 'en_attente');
        if (existante) return { erreur: 'Une demande est déjà en cours pour ce dossier' };

        const maintenant = new Date();
        const echeance = new Date(maintenant.getTime() + CONFIG.DELAI_REPONSE_MINUTES * 60000);

        const demande = {
            id: nouvelId(),
            dossierId,
            transitaireId,
            statut: 'en_attente',
            envoyeeLe: maintenantISO(),
            echeanceLe: echeance.toISOString(),
            repondueLe: null,
            motifRefus: null
        };
        demandes.push(demande);
        ecrire('demandes', demandes);

        // Mettre à jour le dossier
        d.demandeActiveId = demande.id;
        d.statut = 'envoye';
        d.historique = d.historique || [];
        d.historique.push({ date: maintenantISO(), auteur: 'client', texte: 'Demande envoyée au transitaire' });
        ecrire('dossiers', dossiers);

        // Notification au transitaire
        const t = transitaireParId(transitaireId);
        if (t) {
            creerNotification({
                userId: transitaireId,
                type: 'demande',
                texte: 'Nouvelle demande de dossier : à accepter ou refuser avant ' + echeance.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
                lien: 'dossiers-recus.html?id=' + dossierId
            });
        }

        return { ok: true, demande };
    }

    async function accepterDemande(demandeId, transitaireId) {
        if (estSurServeur() && estConnecte()) {
            const r = await api('/api/demandes/' + demandeId + '/reponse', {
                methode: 'POST', corps: { accepter: true }
            });
            majCache(d => {
                const i = d.demandes.findIndex(x => x.id === demandeId);
                if (i >= 0) d.demandes[i] = r.demande;
                const j = d.dossiers.findIndex(x => x.id === r.dossier.id);
                if (j >= 0) d.dossiers[j] = Object.assign(d.dossiers[j], r.dossier);
            });
            return r.demande;
        }
        return accepterDemandeLocal(demandeId, transitaireId);
    }

    function accepterDemandeLocal(demandeId, transitaireId) {
        const demandes = lire('demandes') || [];
        const dm = demandes.find(x => x.id === demandeId);
        if (!dm) return { erreur: 'Demande introuvable' };
        if (dm.transitaireId !== transitaireId) return { erreur: 'Non autorisé' };

        // Vérifier que la demande n'a pas expiré
        if (dm.statut === 'en_attente' && new Date() > new Date(dm.echeanceLe)) {
            dm.statut = 'expiree';
            dm.repondueLe = maintenantISO();
            ecrire('demandes', demandes);
            return { erreur: 'La demande a expiré. Acceptation refusée.' };
        }

        if (dm.statut !== 'en_attente') return { erreur: 'Demande déjà traitée' };

        dm.statut = 'acceptee';
        dm.repondueLe = maintenantISO();
        ecrire('demandes', demandes);

        // Mettre à jour le dossier
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dm.dossierId);
        if (d) {
            d.transitaireId = transitaireId;
            d.statut = 'accepte';
            d.demandeActiveId = null;
            d.transitairesExclus = d.transitairesExclus || [];
            d.historique = d.historique || [];
            d.historique.push({ date: maintenantISO(), auteur: 'transitaire', texte: 'Demande acceptée' });
            ecrire('dossiers', dossiers);

            // Notification au client
            creerNotification({
                userId: d.clientId,
                type: 'demande_acceptee',
                texte: 'Votre dossier ' + d.numero + ' a été accepté par le transitaire',
                lien: 'suivi-demande.html?id=' + d.id
            });

            // Message automatique d'ouverture de conversation
            envoyerMessage(d.id, transitaireId, 'transitaire', 'Bonjour, j\'ai accepté votre dossier ' + d.numero + '. Je suis à votre disposition pour la suite.');
        }

        return { ok: true };
    }

    async function refuserDemande(demandeId, transitaireId, motif) {
        if (estSurServeur() && estConnecte()) {
            const r = await api('/api/demandes/' + demandeId + '/reponse', {
                methode: 'POST', corps: { accepter: false, motif: motif }
            });
            majCache(d => {
                const i = d.demandes.findIndex(x => x.id === demandeId);
                if (i >= 0) d.demandes[i] = r.demande;
                const j = d.dossiers.findIndex(x => x.id === r.dossier.id);
                if (j >= 0) d.dossiers[j] = Object.assign(d.dossiers[j], r.dossier);
            });
            return r.demande;
        }
        return refuserDemandeLocal(demandeId, transitaireId, motif);
    }

    function refuserDemandeLocal(demandeId, transitaireId, motif) {
        const demandes = lire('demandes') || [];
        const dm = demandes.find(x => x.id === demandeId);
        if (!dm) return { erreur: 'Demande introuvable' };
        if (dm.transitaireId !== transitaireId) return { erreur: 'Non autorisé' };

        if (dm.statut === 'en_attente' && new Date() > new Date(dm.echeanceLe)) {
            dm.statut = 'expiree';
            dm.repondueLe = maintenantISO();
            ecrire('demandes', demandes);
            return { erreur: 'La demande a expiré.' };
        }

        if (dm.statut !== 'en_attente') return { erreur: 'Demande déjà traitée' };

        dm.statut = 'refusee';
        dm.repondueLe = maintenantISO();
        dm.motifRefus = motif || null;
        ecrire('demandes', demandes);

        // Mettre à jour le dossier
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dm.dossierId);
        if (d) {
            d.demandeActiveId = null;
            d.transitairesExclus = d.transitairesExclus || [];
            if (!d.transitairesExclus.includes(transitaireId)) d.transitairesExclus.push(transitaireId);
            d.historique = d.historique || [];
            d.historique.push({ date: maintenantISO(), auteur: 'transitaire', texte: 'Demande refusée' + (motif ? ' : ' + motif : '') });
            ecrire('dossiers', dossiers);

            // Notification au client
            const t = transitaireParId(transitaireId);
            creerNotification({
                userId: d.clientId,
                type: 'demande_refusee',
                texte: 'Le transitaire ' + (t ? t.societe : '') + ' a refusé votre demande. Veuillez choisir un autre transitaire.',
                lien: 'transitaires-disponibles.html?dossier=' + d.id
            });
        }

        return { ok: true };
    }

    async function annulerDemande(demandeId, clientId) {
        if (estSurServeur() && estConnecte()) {
            const r = await api('/api/demandes/' + demandeId + '/annuler', { methode: 'POST', corps: {} });
            majCache(d => {
                const i = d.demandes.findIndex(x => x.id === demandeId);
                if (i >= 0) d.demandes[i] = r.demande;
                const j = d.dossiers.findIndex(x => x.id === r.dossier.id);
                if (j >= 0) d.dossiers[j] = Object.assign(d.dossiers[j], r.dossier);
            });
            return r.demande;
        }
        return annulerDemandeLocal(demandeId, clientId);
    }

    function annulerDemandeLocal(demandeId, clientId) {
        const demandes = lire('demandes') || [];
        const dm = demandes.find(x => x.id === demandeId);
        if (!dm) return { erreur: 'Demande introuvable' };
        if (dm.statut !== 'en_attente') return { erreur: 'Annulation impossible' };

        dm.statut = 'annulee';
        dm.repondueLe = maintenantISO();
        ecrire('demandes', demandes);

        // Remettre le dossier en état "prêt pour choix"
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dm.dossierId);
        if (d && d.clientId === clientId) {
            d.demandeActiveId = null;
            d.statut = 'envoye'; // Reste "envoye" mais sans demande active
            d.historique = d.historique || [];
            d.historique.push({ date: maintenantISO(), auteur: 'client', texte: 'Demande annulée par le client' });
            ecrire('dossiers', dossiers);
        }

        return { ok: true };
    }

    /* Vérifier les demandes expirées (appelée au chargement + toutes les 30s)

       L'expiration des demandes est une action du système : elle
       tourne sur le serveur, pas dans le navigateur. Les appels
       n'attendent pas le résultat, on absorbe donc l'échec ici. */
    function verifierExpirations() {
        if (!estSurServeur() || !estConnecte()) return Promise.resolve(0);
        return api('/api/demandes/expirer', { methode: 'POST', corps: {} })
            .then(function (r) { return r.expirees || 0; })
            .catch(function () { return 0; });
    }
    function listerTransitairesCompatiblesPourDossier(dossierId) {
        const dossiers = lire('dossiers') || [];
        const d = dossiers.find(x => x.id === dossierId);
        if (!d || !d.colis) return [];

        const exclus = d.transitairesExclus || [];
        return listerTransitaires().filter(t => {
            if (t.statutVerification !== 'verifie') return false;
            if (!abonnementEnRegle(statutAbonnement(t.id))) return false;
            if (exclus.includes(t.id)) return false;
            if (t.paysCouverts && !t.paysCouverts.includes(d.colis.paysDestination)) return false;
            if (t.modes && !t.modes.includes(d.colis.modeTransport)) return false;
            if (t.typesColis && !t.typesColis.includes(d.colis.type)) return false;
            return true;
        });
    }

    /* ============================================================
       POINT D'EXTENSION FUTUR (e-mail / SMS)
       Appelé à chaque notification — à implémenter côté serveur.
       ============================================================ */
    function envoyerEmail(destinataire, sujet, corps) {
        // TODO serveur : brancher un service d'e-mail (SendGrid, Mailgun, etc.)
        console.log('[API] E-mail (non envoyé en démo) →', destinataire, sujet);
        return false;
    }

    function envoyerSMS(destinataire, texte) {
        // TODO serveur : brancher un agrégateur SMS (Twilio, Africa's Talking, etc.)
        console.log('[API] SMS (non envoyé en démo) →', destinataire, texte);
        return false;
    }

    /* ---------- Paiement (serveur) ---------- */
    async function paiementInitier(donnees) {
        return api('/api/paiement/initier', { methode: 'POST', corps: donnees });
    }

    async function paiementConfirmer(id) {
        return api('/api/paiement/confirmer', { methode: 'POST', corps: { id } });
    }

    async function paiementHistorique() {
        const r = await api('/api/paiement/historique', { methode: 'GET' });
        return r.paiements || [];
    }

    async function paiementPrestataires() {
        const r = await api('/api/paiement/prestataires', { methode: 'GET' });
        return r.prestataires || [];
    }

    async function abonnementStatutServeur() {
        const r = await api('/api/abonnement/statut', { methode: 'GET' });
        return r || { statut: 'aucun', joursRestants: 0 };
    }

    /* ---------- Suivi / estimation ---------- */

    /* Calcul public : date de commande + deux pays → fenêtre de
       livraison (le mode de transport est déduit et renvoyé). */
    async function estimerArrivee(date, origine, destination) {
        const q = '?date=' + encodeURIComponent(date) +
                  '&origine=' + encodeURIComponent(origine) +
                  '&destination=' + encodeURIComponent(destination);
        const r = await api('/api/estimation' + q);
        return r.estimation || null;
    }

    /* Recherche dans SES dossiers uniquement (le serveur filtre sur
       le compte connecté). Jamais de numéro à saisir. */
    async function rechercherSuivi(date, origine, destination) {
        if (!estSurServeur() || !estConnecte()) return [];
        const q = '?date=' + encodeURIComponent(date) +
                  '&origine=' + encodeURIComponent(origine) +
                  '&destination=' + encodeURIComponent(destination);
        const r = await api('/api/suivi/recherche' + q);
        return r.dossiers || [];
    }

    /* ---------- Profil (serveur) ---------- */

    /* Enregistre les modifications de profil et met à jour la session
       en mémoire, pour que le menu et la page restent cohérents. */
    async function majProfil(donnees) {
        if (!estSurServeur() || !estConnecte()) {
            throw new Error('La modification du profil nécessite le serveur.');
        }
        const r = await api('/api/moi', { methode: 'PUT', corps: donnees });
        if (r.utilisateur) {
            const precedent = window.__VYR_SESSION__ || {};
            window.__VYR_SESSION__ = {
                utilisateur: r.utilisateur,
                donnees: precedent.donnees || { dossiers: [], demandes: [] }
            };
        }
        return r;
    }

    /* ---------- Mot de passe oublié (serveur) ---------- */
    async function motDePasseOublie(email) {
        if (!estSurServeur()) throw new Error('Cette action nécessite le serveur.');
        return api('/api/mot-de-passe/oublie', { methode: 'POST', corps: { email: email } });
    }

    async function reinitialiserMotDePasse(jeton, nouveau) {
        if (!estSurServeur()) throw new Error('Cette action nécessite le serveur.');
        return api('/api/mot-de-passe/reinitialiser', {
            methode: 'POST', corps: { jeton: jeton, nouveau: nouveau }
        });
    }

    /* ---------- Contact (serveur) ---------- */
    async function envoyerContact(donnees) {
        if (!estSurServeur()) throw new Error('Le formulaire nécessite le serveur.');
        return api('/api/contact', { methode: 'POST', corps: donnees });
    }

    /* ---------- Administration (serveur) ----------
       Point d'entrée unique : les routes /api/admin/* vérifient
       elles-mêmes le droit d'administration. */
    async function admin(chemin, options) {
        const o = options || {};
        return api('/api/admin' + chemin, {
            methode: o.methode || 'GET',
            corps: o.corps
        });
    }

    /* ---------- Régimes douaniers ---------- */

    /* Liste unique servie par le serveur (serveur/regimes.js). */
    let cacheRegimes = null;
    async function listerRegimes() {
        if (cacheRegimes) return cacheRegimes;
        const r = await api('/api/regimes');
        cacheRegimes = r;
        return r;
    }

    /* Confirmation du régime par le transitaire en charge : le serveur
       refuse toute autre personne. */
    async function confirmerRegime(dossierId, code) {
        if (!estSurServeur() || !estConnecte()) {
            throw new Error('Action indisponible hors serveur.');
        }
        const r = await api('/api/dossiers/' + encodeURIComponent(dossierId) + '/regime', {
            methode: 'POST', corps: { code: code }
        });
        majCache(d => {
            const i = (d.dossiers || []).findIndex(x => x.id === dossierId);
            if (i >= 0 && r.dossier) {
                d.dossiers[i].regime = r.dossier.regime;
                d.dossiers[i].regimeConfirmeLe = r.dossier.regimeConfirmeLe;
            }
        });
        return r.dossier;
    }

    /* ---------- Pièces exigées ---------- */

    /* Liste unique servie par le serveur (data/pieces.json). */
    let cachePieces = null;
    async function listerPieces() {
        if (cachePieces) return cachePieces;
        const r = await api('/api/pieces');
        cachePieces = r.pieces || {};
        return cachePieces;
    }

    /* Le transitaire en charge réclame les pièces manquantes. */
    async function rappelPieces(dossierId) {
        return api('/api/dossiers/' + encodeURIComponent(dossierId) + '/rappel-pieces', {
            methode: 'POST'
        });
    }

    /* ---------- Annonces maritimes ---------- */

    /* Annonces publiques des compagnies maritimes (arrivée,
       incident, disponibilité), éventuellement filtrées par port. */
    async function listerAnnonces(port) {
        const q = port ? '?port=' + encodeURIComponent(port) : '';
        const r = await api('/api/annonces' + q);
        return r.annonces || [];
    }

    /* Annuaire public des sociétés maritimes. */
    async function listerMaritimes() {
        const r = await api('/api/maritimes');
        return r.societes || [];
    }

    /* Prochaines escales des navires. */
    async function listerEscales() {
        const r = await api('/api/escales');
        return r.escales || [];
    }

    /* ---------- Espace maritime (serveur) ---------- */

    async function maritimeMoi() {
        const r = await api('/api/maritime/moi');
        return r.societe || null;
    }

    async function maritimeAnnonces() {
        const r = await api('/api/maritime/annonces');
        return r.annonces || [];
    }

    async function maritimePublierAnnonce(donnees) {
        return api('/api/maritime/annonces', { methode: 'POST', corps: donnees });
    }

    async function maritimeSupprimerAnnonce(id) {
        return api('/api/maritime/annonces/' + encodeURIComponent(id), { methode: 'DELETE' });
    }

    async function maritimeEscales() {
        const r = await api('/api/maritime/escales');
        return r.escales || [];
    }

    async function maritimePublierEscale(donnees) {
        return api('/api/maritime/escales', { methode: 'POST', corps: donnees });
    }

    async function maritimeSupprimerEscale(id) {
        return api('/api/maritime/escales/' + encodeURIComponent(id), { methode: 'DELETE' });
    }

    /* ---------- Devis ---------- */

    /* Le transitaire en charge chiffre les prestations : le total est
       recalculé par le serveur, jamais accepté du navigateur. */
    async function creerDevis(dossierId, lignes, valideJours) {
        if (!estSurServeur() || !estConnecte()) throw new Error('Action indisponible hors serveur.');
        return api('/api/dossiers/' + encodeURIComponent(dossierId) + '/devis', {
            methode: 'POST', corps: { lignes: lignes, valideJours: valideJours }
        });
    }

    async function listerDevis(dossierId) {
        if (!estSurServeur() || !estConnecte()) return [];
        const r = await api('/api/dossiers/' + encodeURIComponent(dossierId) + '/devis');
        return r.devis || [];
    }

    /* Réponse du client du dossier : accepter ou refuser. */
    async function repondreDevis(devisId, accepter) {
        return api('/api/devis/' + encodeURIComponent(devisId) + '/reponse', {
            methode: 'POST', corps: { accepter: !!accepter }
        });
    }

    /* ---------- Exposition ---------- */
    return {
        // Auth
        inscrire, connecter, deconnecter, utilisateurCourant,
        estSurServeur, utilisateurInjecte,
        changerMotDePasse, majProfil, motDePasseOublie, reinitialiserMotDePasse,
        rafraichirMessagerie, envoyerDocuments,
        envoyerContact, admin,
        // Régimes douaniers
        listerRegimes, confirmerRegime,
        // Devis
        creerDevis, listerDevis, repondreDevis,
        // Pièces exigées
        listerPieces, rappelPieces,
        // Annonces maritimes
        listerAnnonces, listerMaritimes, listerEscales,
        // Espace maritime
        maritimeMoi, maritimeAnnonces, maritimePublierAnnonce, maritimeSupprimerAnnonce,
        maritimeEscales, maritimePublierEscale, maritimeSupprimerEscale,
        supprimerDocument, supprimerDocumentLocal,
        // Transitaires
        listerTransitaires, listerTransitairesCompatibles, transitaireParId,
        listerUtilisateurs,
        // Dossiers
        creerDossier, modifierDossier, ajouterDocument,
        listerDossiers, dossierParId, changerStatut,
        // Demandes
        creerDemande, accepterDemande, refuserDemande, annulerDemande,
    libelleStatutAbonnement,

        verifierExpirations, getDossierPourTransitaire, listerTransitairesCompatiblesPourDossier,
        listerDemandes,
        // Suivi / estimation
        estimerArrivee, rechercherSuivi,
        // Favoris
        ajouterFavori, retirerFavori, estFavori, listerFavoris,
        // Messagerie
        envoyerMessage, listerConversations, listerMessages, marquerLu, nomCorrespondant,
        // Notifications
        creerNotification, listerNotifications, notificationsNonLues, marquerNotificationLue, marquerToutLu,
        // Avis
        noterTransitaire, listerAvisTransitaire,
        // Abonnement
        souscrireAbonnement, renouvelerAbonnement, statutAbonnement, historiquePaiements,
        abonnementEnRegle, joursAvantEcheance,
        abonnementStatutServeur,
        // Paiement (serveur)
        paiementInitier, paiementConfirmer, paiementHistorique, paiementPrestataires,
        // Extension
        envoyerEmail, envoyerSMS,
        // Utilitaires
        stockageDisponible: function () { return stockageDisponible; }
    };
})();
