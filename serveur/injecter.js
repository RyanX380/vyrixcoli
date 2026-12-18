/* ============================================================
   VyRixcoli — injection de la session dans les pages
   ------------------------------------------------------------
   Pourquoi faire cela ?

   Presque tout le front appelle Auth.utilisateurCourant() de façon
   SYNCHRONE (construire le menu, protéger une page, poser des
   pastilles). Or une session vit désormais sur le serveur : la
   récupérer demande une requête, donc du temps.

   Plutôt que de rendre asynchrone les 22 pages — un grand
   remaniement pour un bénéfice nul — le serveur place l'utilisateur
   connecté directement dans le HTML qu'il renvoie.

   Le front lit alors window.__VYR_SESSION__ immédiatement, dès la
   première ligne. Et comme c'est le serveur qui écrit, le client ne
   peut pas s'attribuer une session : c'est la même garantie qu'un
   JWT signé, sans la complexité.
   ============================================================ */

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const sessions = require('./sessions');
const config = require('./config');
const saisons = require('./saisons');
const { un, tout } = require('./db');
const conversations = require('./conversations');
const {
    dossierDepuisLigne,
    dossierDepuisLigneAvecDocuments,
    demandeDepuisLigne
} = require('./convertir');

/* Marqueur unique : s'il est déjà présent (cache, double inclusion),
   on ne réinjecte pas. */
/* Plafond de messages injectes dans chaque page. Au-dela, la page
   doit aller chercher le reste sur le serveur : on ne veut pas
   qu'un utilisateur tres actif alourdisse toutes les pages. */
const PLAFOND_MESSAGES = 200;

const MARQUEUR = 'window.__VYR_SESSION__';

function profil(u) {
    if (!u) return null;
    return {
        id: u.id,
        role: u.role,
        nom: u.nom,
        email: u.email,
        telephone: u.telephone || '',
        pays: u.pays || '',
        adresse: u.adresse || '',
        ville: u.ville || '',
        estAdmin: !!u.est_admin,
        estMaritime: !!u.est_maritime,
        creeLe: u.cree_le
    };
}

/* Renvoie l'utilisateur de la requête, sans l'injecter. */
function utilisateurDe(req) {
    const s = sessions.lireSession(req);
    if (!s) return null;
    return un('SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', s.user_id) || null;
}

/* Charge les données dont la page a besoin pour s'afficher :
   les dossiers de l'utilisateur. Elles sont injectées dans le HTML
   pour que les lectures restent synchrones côté front, exactement
   comme pour la session. */

/* Le profil complet d'un transitaire : son activité et son
   abonnement, lus en base et renvoyés au front. L'abonnement est ce
   qui décide s'il peut encore recevoir des dossiers — sans lui, le
   statut calculé côté client tombe toujours sur « aucun ». */
function profilTransitaireDe(u) {
    if (!u || u.role !== 'transitaire') return null;
    const t = un('SELECT * FROM transitaires WHERE user_id = ?', u.id);
    if (!t) return null;
    const ab = un('SELECT statut, debut, fin FROM abonnements WHERE transitaire_id = ?', u.id);
    return {
        id: u.id,
        nom: u.nom,
        email: u.email,
        telephone: u.telephone || '',
        societe: t.societe || '',
        registre: t.registre || '',
        paysCouverts: JSON.parse(t.pays_couverts || '[]'),
        modes: JSON.parse(t.modes || '[]'),
        typesColis: JSON.parse(t.types_colis || '[]'),
        specialites: JSON.parse(t.specialites || '[]'),
        statutVerification: t.statut_verification || 'en_attente',
        noteMoyenne: t.note_moyenne || 0,
        nombreAvis: t.nombre_avis || 0,
        delaiReponseHeures: t.delai_reponse_heures || 48,
        abonnement: (ab || config.accesGratuitActif())
            ? {
                statut: ab ? ab.statut : 'essai',
                debut: ab ? ab.debut : null,
                fin: ab ? ab.fin : null,
                /* Accès gratuit en cours : le front traite le compte
                   comme en règle, même si l'essai est échu. */
                accesGratuit: config.accesGratuitActif(),
                jusquAu: config.accesGratuitJusquAu
            }
            : null
    };
}

/* Profils publics des transitaires vérifiés : le front les lit de
   façon synchrone pour choisir un transitaire. Sans cette injection,
   il retombait sur les ids fictifs de CONFIG.COMPTES_DEMO, refusés
   par le serveur. */
function transitairesPublics() {
    return tout(
        "SELECT * FROM utilisateurs WHERE role = 'transitaire' AND actif = 1 ORDER BY nom"
    ).map(profilTransitaireDe)
     .filter(t => t && t.statutVerification === 'verifie');
}

function donneesDe(req, utilisateur) {
    /* Les clés sont toujours présentes, même sans session : le front
       y écrit après une connexion, et s'il en manquait une, la
       première écriture planterait. */
    if (!utilisateur) {
        return { dossiers: [], demandes: [], notifications: [],
                 conversations: [], messages: [], messagerie: [],
                 transitaires: transitairesPublics(),
                 monTransitaire: null };
    }
    const lignes = utilisateur.role === 'client'
        ? tout('SELECT * FROM dossiers WHERE client_id = ? ORDER BY cree_le DESC', utilisateur.id)
        : tout('SELECT * FROM dossiers WHERE transitaire_id = ? ORDER BY cree_le DESC', utilisateur.id);

    const dossiers = lignes.map(dossierDepuisLigneAvecDocuments);
    const ids = dossiers.map(d => d.id);
    const demandes = ids.length
        ? tout(
            'SELECT * FROM demandes WHERE dossier_id IN (' +
            ids.map(() => '?').join(',') + ') ORDER BY cree_le DESC', ...ids)
        : [];

    /* La cloche de la barre de navigation a besoin du compte exact :
       on les limite aux 50 plus récentes, comme la route API. */
    const notifications = tout(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY cree_le DESC LIMIT 50',
        utilisateur.id
    ).map(r => ({
        id: r.id, userId: r.user_id, type: r.type || '',
        texte: r.texte || '', lien: r.lien || '',
        lu: !!r.lu, creeLe: r.cree_le
    }));

    /* Conversations et messages.
       Ils sont injectés comme le reste, pour que messagerie.js
       continue de lire de façon synchrone. Un plafond évite qu'un
       utilisateur très actif alourdisse chaque page du site : au-delà,
       la page rafraîchit et ira chercher la suite sur le serveur. */
    const lignesConversation = tout(
        'SELECT * FROM conversations WHERE a_id = ? OR b_id = ? ORDER BY maj_le DESC',
        utilisateur.id, utilisateur.id
    );
    const messages = tout(
        `SELECT m.*, m.rowid AS seq_ligne FROM messages m
         JOIN conversations c ON c.id = m.conversation_id
         WHERE c.a_id = ? OR c.b_id = ?
         ORDER BY m.cree_le DESC LIMIT ?`,
        utilisateur.id, utilisateur.id, PLAFOND_MESSAGES
    ).reverse();

    return {
        dossiers: dossiers,
        /* Son propre profil d'transitaire, abonnement compris.
           Sans cela, Api.statutAbonnement() ne trouvait rien et
           annoncait « compte aucun » a un transitaire en essai. */
        monTransitaire: profilTransitaireDe(utilisateur),
        transitaires: transitairesPublics(),
        demandes: demandes.map(demandeDepuisLigne),
        notifications: notifications,
        conversations: lignesConversation.map(r => ({ id: r.id, dossierId: r.dossier_id, aId: r.a_id, bId: r.b_id, majLe: r.maj_le })),
        /* La liste complete, avec le nom du correspondant pris sur le
           serveur. Sans elle, messagerie.js devinait le nom dans le
           stockage local et affichait « — » sur un autre appareil. */
        messagerie: conversations.listePour(utilisateur).slice(0, 60),
        messages: messages.map(r => ({
            id: r.id, dossierId: r.dossier_id, conversationId: r.conversation_id,
            seq: (r.seq_ligne === undefined ? r.rowid : r.seq_ligne) || 0,
            deId: r.expediteur_id, texte: r.texte || '',
            lu: !!r.lu, creeLe: r.cree_le
        }))
    };
}

/* Middleware : ne s'occupe que des pages HTML. Tout le reste
   (css, js, images, api) passe au traitement normal. */
/* Le HTML renvoyé contient la session de l'utilisateur : il ne doit
   JAMAIS être mis en cache.

   Un cache.shared (CDN, proxy, navigateur) pourrait resservir la page
   d'une autre personne, ou une version périmée où l'utilisateur
   semblait connecté alors qu'il ne l'est plus. On impose donc
   no-store, et l'on ne laisse pas non plus de revalidation
   servir un 304 avec l'ancien corps. */

/* Jeton unique par réponse. Il n'a de valeur que dans la
   requête courante : c'est ce qui distingue « le script de notre
   site » de « un script injecté par quelqu'un d'autre ». */
function nonceAleatoire() {
    return crypto.randomBytes(16).toString('base64');
}

/* Pose le nonce sur chaque script inline. On ne touche pas aux
   scripts externes : ils sont déjà couverts par 'self'. */
function poserNonce(html, nonce) {
    return html.replace(/<script(?![^>]*\bsrc=)([^>]*)>/g,
        function (total, attrs) {
            /* Si un nonce est deja present (double injection), on le
               remplace plutot que d'en mettre deux. */
            const sansNonce = attrs.replace(/\snonce="[^"]*"/g, '');
            return '<script nonce="' + nonce + '"' + sansNonce + '>';
        });
}

function envoyerHtml(res, html, nonce) {
    const avecNonce = poserNonce(html, nonce);
    res.set({
        'Content-Security-Policy': [
            "default-src 'self'",
            /* Le nonce autorise exactement les scripts inline de cette
               reponse, et rien d'autre. */
            "script-src 'self' 'nonce-" + nonce + "'",
            /* Les polices sont desormais hebergees avec le site
               (css/polices.css). Google Fonts n'est plus autorise :
               sa feuille de style bloquait l'affichage pendant sa
               reponse — environ 2 secondes sur une connexion 3G
               faible — et elle transmettait l'adresse IP de chaque
               visiteur a un tiers, alors que le service traite des
               donnees de colis et des informations personnelles. */
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self'",
            "img-src 'self' data:",
            "connect-src 'self'",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'"
        ].join('; '),
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        'Pragma': 'no-cache',
        'Expires': '0'
    });
    res.type('html').send(avecNonce);
}

function injector(root) {
    return function (req, res, next) {
        const chemin = decodeURIComponent(req.path.split('?')[0]);

        const estRacine = chemin === '/' || chemin === '';
        const estHtml = estRacine || /\.html?$/.test(chemin);

        if (!estHtml || req.method !== 'GET') return next();

        const fichier = estRacine
            ? path.join(root, 'index.html')
            : path.join(root, chemin);

        /* On ne laisse pas remonter le chemin hors du dossier servi. */
        if (!path.resolve(fichier).startsWith(path.resolve(root))) return next();

        fs.readFile(fichier, 'utf8', (err, html) => {
            if (err) return next();

            if (html.indexOf(MARQUEUR) >= 0) {
                envoyerHtml(res, html, nonceAleatoire());
                return;
            }

            let u = null;
            try {
                u = utilisateurDe(req);
            } catch (e) {
                console.error('[session] lecture impossible :', e.message);
            }

            /* Insertion avant </head> pour que le script soit disponible
               avant le premier appel à Auth.utilisateurCourant(). */
            const donnees = donneesDe(req, u);
            const bloc =
                '<script>' + MARQUEUR + ' = ' +
                JSON.stringify({ utilisateur: profil(u), donnees: donnees }).replace(/</g, '\\u003c') +
                '; window.__VYR_SAISON__ = ' +
                JSON.stringify(saisons.info()).replace(/</g, '\\u003c') +
                ';</script>\n';

            const injecte = html.indexOf('</head>') >= 0
                ? html.replace('</head>', bloc + '</head>')
                : bloc + html;

            envoyerHtml(res, injecte, nonceAleatoire());
        });
    };
}

module.exports = { injector, utilisateurDe, profil };