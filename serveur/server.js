/* ============================================================
   VyRixcoli — serveur
   ------------------------------------------------------------
   Sert le site (index.html, css/, js/, pages/…) et expose l'API.

   Démarrage :  node serveur/server.js
   Puis ouvrir http://localhost:3000
   ============================================================ */

'use strict';

const express = require('express');
const path = require('node:path');

const config = require('./config');
const { FICHIER, un, executer } = require('./db');
const sessions = require('./sessions');
const compression = require('./compression');

const app = express();

app.disable('x-powered-by');

/* Administrateur désigné par l'environnement : sans accès shell à
   l'hébergeur, c'est le moyen simple de donner le droit d'admin.
   VYR_ADMIN_EMAIL=adresse@exemple.com promeut ce compte s'il existe
   déjà (sinon, il le sera à sa première connexion, voir routes/auth.js). */
(function promouvoirAdmin() {
    const email = String(process.env.VYR_ADMIN_EMAIL || '').trim().toLowerCase();
    if (!email) return;
    const u = un('SELECT id FROM utilisateurs WHERE email = ?', email);
    if (u) executer('UPDATE utilisateurs SET est_admin = 1 WHERE id = ?', u.id);
})();

/* ------------------------------------------------------------
   Compression
   ------------------------------------------------------------
   Placée avant tout le reste : elle enveloppe res.write et res.end,
   donc elle couvre aussi bien les fichiers statiques que les pages
   HTML réécrites par injecter.js, et les réponses de l'API.
   ------------------------------------------------------------ */
app.use(compression);
/* ------------------------------------------------------------
   En-têtes de sécurité
   ------------------------------------------------------------
   La CSP est posée par injecter.js, qui doit y ajouter le nonce des
   scripts inline : elle est donc définie là, pas ici.
   ------------------------------------------------------------ */
app.use((req, res, next) => {
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
        /* Isole notre fenêtre d'une page ouverte par un lien entrant. */
        'Cross-Origin-Opener-Policy': 'same-origin'
    });
    if (config.cookieSecur) {
        /* HSTS : à n'activer qu'une fois le HTTPS réellement en place,
           sinon on bloque l'accès en HTTP sans retour possible. */
        res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
});

/* On garde aussi le corps brut : la signature du webhook de paiement
   porte sur les octets exacts reçus, pas sur le JSON re-sérialisé. */
app.use(express.json({
    limit: '1mb',
    verify: (req, res, tampon) => { req.rawBody = tampon; }
}));

/* ------------------------------------------------------------
   Anti-CSRF (défense en profondeur)
   ------------------------------------------------------------
   Le cookie est déjà SameSite=Lax, ce qui bloque les écritures
   depuis un autre site. On vérifie en plus que l'écriture vient de
   notre propre origine quand le navigateur l'annonce : un site
   étranger ne peut pas faire agir un utilisateur connecté.
   Les appels sans Origin (webhooks, tests, outils serveur) restent
   acceptés : ce ne sont pas des requêtes de navigateur. */
app.use((req, res, next) => {
    const methodes = ['POST', 'PUT', 'PATCH', 'DELETE'];
    if (methodes.indexOf(req.method) === -1 || !req.path.startsWith('/api/')) return next();

    const origine = req.headers.origin;
    if (!origine) return next();

    let hote = null;
    try { hote = new URL(origine).host.toLowerCase(); } catch (e) { hote = null; }
    if (!hote) return res.status(403).json({ erreur: 'Origine non autorisée.' });

    /* Derrière un proxy (Netlify -> Railway), l'hôte reçu n'est pas
       celui que voit le navigateur : on accepte aussi l'hôte transmis
       et l'adresse publique configurée (VYR_URL_PUBLIQUE). */
    const hotes = new Set();
    const ajouter = (v) => { if (v) hotes.add(String(v).toLowerCase()); };
    ajouter(req.headers.host);
    ajouter(req.headers['x-forwarded-host']);
    try { ajouter(new URL(config.urlPublique).host); } catch (e) { /* adresse absente */ }

    if (!hotes.has(hote)) {
        return res.status(403).json({ erreur: 'Origine non autorisée.' });
    }
    next();
});

/* ------------------------------------------------------------
   Journalisation : une ligne par requête, avec son temps.
   ------------------------------------------------------------ */
app.use((req, res, next) => {
    const debut = Date.now();
    res.on('finish', () => {
        if (!req.path.startsWith('/api/')) return;
        const ms = Date.now() - debut;
        console.log('  ' + req.method + ' ' + req.originalUrl +
            ' -> ' + res.statusCode + ' (' + ms + ' ms)');
    });
    next();
});

/* ------------------------------------------------------------
   API
   ------------------------------------------------------------ */
app.use('/api', require('./routes/auth'));
/* Le routeur de suivi doit être posé AVANT celui des dossiers :
   ce dernier exige une session sur toutes les routes /api qui le
   traversent, y compris /api/estimation (publique). */
app.use('/api', require('./routes/suivi'));
app.use('/api', require('./routes/regimes'));
app.use('/api', require('./routes/annonces').router);
/* Webhooks : sans session, la signature fait foi. Montés avant les
   routeurs qui exigent une session sur tout /api. */
app.use('/api', require('./routes/webhooks'));
/* Contact est public, et l'administration a sa propre garde : les
   deux passent AVANT le routeur des dossiers, qui exige une session
   sur tout ce qu'il traverse. */
app.use('/api', require('./routes/contact'));
app.use('/api', require('./routes/dossiers'));
app.use('/api', require('./routes/documents').router);
app.use('/api', require('./routes/messagerie'));
app.use('/api', require('./routes/paiement'));
/* Monté sur /api/maritime : sa garde ne s'applique qu'à cet espace. */
app.use('/api/maritime', require('./routes/maritime'));
/* En dernier : son middleware s'applique à tout ce qui le traverse,
   il ne doit donc pas passer devant les autres routeurs. */
app.use('/api', require('./routes/admin'));

/* Toute route /api/ inconnue doit renvoyer du JSON, jamais l'index :
   sinon le front verrait du HTML en attendant du JSON. */
app.use('/api', (req, res) => {
    res.status(404).json({ erreur: 'Route inconnue : ' + req.path });
});

/* ------------------------------------------------------------
   Fichiers téléversés : hors du dossier servi
   ------------------------------------------------------------ */
const DOSSIER_TELEVERS = process.env.VYR_FICHIERS || path.join(__dirname, 'donnees', 'fichiers');

/* Même si un fichier échappait au filtre d'extension, il ne sera
   jamais exécuté ni interprété : type imposé, nosniff, sandbox.

   Accès : session obligatoire, et chaque compte ne voit QUE son
   propre dossier (u<id>) — la route « telecharger » vérifie déjà
   la propriété, ce middleware empêche de contourner par l'adresse
   directe. */
app.use('/fichiers', (req, res, next) => {
    const s = sessions.lireSession(req);
    if (!s) return res.status(401).json({ erreur: 'Connectez-vous.' });
    let premier = '';
    try { premier = decodeURIComponent(req.path).split('/')[1] || ''; } catch (e) { premier = ''; }
    if (premier.toLowerCase() !== ('u' + s.user_id).toLowerCase()) {
        return res.status(403).json({ erreur: 'Accès refusé.' });
    }
    next();
}, express.static(DOSSIER_TELEVERS, {
    index: false,
    dotfiles: 'deny',
    setHeaders: function (res) {
        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    }
}));

/* ------------------------------------------------------------
   Site
   ------------------------------------------------------------
   On ne sert que ce qui compose le site public. Sans cette liste
   noire, n'importe qui pourrait télécharger serveur/node_modules
   ou _sauvegarde/ en ouvrant simplement l'adresse du dossier.

   Le chemin est décodé (%73 → s), ramené en minuscules et
   normalisé (./, ../, anti-slashes) AVANT la comparaison : sur
   Windows le système de fichiers ignore la casse, donc
   « /Serveur/donnees/vyrixcoli.db » ou « /%73erveur/… » doit être
   bloqué exactement comme « /serveur/… ». /data et /assets ne
   sont pas non plus des fichiers publics.
   ------------------------------------------------------------ */
const A_NE_PAS_SERVIR = [
    '/node_modules', '/serveur', '/_dev', '/_sauvegarde', '/.git',
    '/data', '/assets', '/desktop.ini'
];

function cheminInterdit(brut) {
    let decode = String(brut || '');
    try { decode = decodeURIComponent(decode); } catch (e) { /* encodage invalide : on garde tel quel */ }
    const morceaux = decode.replace(/\\/g, '/').split('/');
    const pile = [];
    for (const m of morceaux) {
        if (!m || m === '.') continue;
        if (m === '..') { pile.pop(); continue; }
        pile.push(m);
    }
    const chemin = ('/' + pile.join('/')).toLowerCase();
    return A_NE_PAS_SERVIR.some(d => chemin === d || chemin.startsWith(d + '/'));
}

app.use((req, res, next) => {
    if (cheminInterdit(req.path)) {
        return res.status(404).json({ erreur: 'Accès refusé.' });
    }
    next();
});

/* ------------------------------------------------------------
   Pages réservées aux comptes connectés
   ------------------------------------------------------------
   Seules l'accueil, la connexion/inscription, la réinitialisation
   du mot de passe et les pages légales restent publiques. Tout le
   reste renvoie vers la connexion : un visiteur sans compte ne peut
   pas ouvrir la plateforme.
   ------------------------------------------------------------ */
const PAGES_PUBLIQUES = new Set([
    '/', '/index.html',
    '/pages/connexion.html',
    '/pages/reinitialiser.html',
    '/pages/acces-refuse.html',
    '/pages/mentions-legales.html',
    '/pages/confidentialite.html',
    /* Contact et À propos restent ouverts : ce sont les liens gardés
       dans le pied de page de l'accueil. */
    '/pages/contact.html',
    '/pages/a-propos.html'
]);

app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const chemin = req.path.toLowerCase();
    /* Seules les pages HTML sont concernées : le CSS, le JS et les
       images de la page de connexion doivent rester accessibles. */
    if (chemin !== '/' && !/\.html?$/.test(chemin)) return next();
    if (PAGES_PUBLIQUES.has(chemin)) return next();
    if (sessions.lireSession(req)) return next();
    return res.redirect(302, '/pages/connexion.html');
});

/* Les pages HTML sont lues puis réécrites avec l'utilisateur
   connecté : c'est ce qui permet au front de savoir immédiatement
   s'il y a quelqu'un sur le compte, sans requête supplémentaire. */
app.use(require('./injecter').injector(config.racineSite));

app.use(express.static(config.racineSite, {
    index: 'index.html',
    extensions: ['html'],
    /* Les fichiers sont ETag, pas de nom hache dans leur URL :
       « no-cache » ne les empeche donc pas d'etre reutilises, il
       oblige seulement le navigateur a redemander et a recevoir un
       304 si rien n'a change.

       Un max-age long serait plus rapide, mais le code servirait
       encore celui d'avant un deploiement pendant toute la duree du
       cache — c'est exactement ce que nous avons endured pendant le
       developpement de la messagerie. */
    setHeaders: function (res, chemin) {
        if (/\.html?$/.test(chemin)) {
            res.set('Cache-Control', 'no-store, private');
        } else {
            res.set('Cache-Control', 'no-cache');
        }
    }
}));

/* Page inconnue -> on renvoie l'accueil, qui gérera la redirection. */
app.use((req, res) => {
    res.status(404).sendFile(path.join(config.racineSite, 'index.html'));
});

/* ------------------------------------------------------------
   Erreurs : jamais de trace technique renvoyée au navigateur.
   ------------------------------------------------------------ */
app.use((err, req, res, next) => {
    console.error('[erreur]', err);
    if (res.headersSent) return next(err);
    res.status(500).json({ erreur: 'Erreur interne du serveur.' });
});

/* ------------------------------------------------------------
   Démarrage
   ------------------------------------------------------------
   On n'écoute que si ce fichier est lancé directement. Les tests
   l'importent pour obtenir l'application et choisissent eux-mêmes
   le port : sans cette garde, importer le serveur déclencherait un
   second listen sur le port déjà pris.
   ------------------------------------------------------------ */
if (require.main === module) {
    const serveur = app.listen(config.port, config.hote, () => {
        sessions.purger();
        console.log('');
        console.log('  VyRixcoli');
        console.log('  ------------------------------------------');
        console.log('  http://localhost:' + config.port);
        console.log('  base      : ' + FICHIER);
        console.log('  env       : ' + config.environnement);
        console.log('  sessions  : ' + config.dureeSessionJours + ' jours');
        console.log('');
    });

    process.on('SIGINT', () => {
        console.log('\n  arrêt du serveur');
        serveur.close(() => process.exit(0));
    });
}

module.exports = app;