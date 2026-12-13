/* ============================================================
   VyRixcoli — configuration du serveur
   ------------------------------------------------------------
   Tout ce qui dépend de l'environnement est lu ici, une fois.
   Les secrets ne sont jamais codés en dur.
   ============================================================ */

'use strict';

const crypto = require('node:crypto');
const path = require('node:path');

const RACINE_SITE = path.join(__dirname, '..');

const config = {
    port: Number(process.env.PORT) || 3000,

    /* Écouter sur toutes les interfaces pour être accessible depuis
       un autre appareil du réseau local pendant les essais. */
    hote: process.env.HOST || '0.0.0.0',

    /* Dossier servi au navigateur : index.html, css/, js/, pages/… */
    racineSite: RACINE_SITE,

    /* Durée d'une session, en jours. */
    dureeSessionJours: Number(process.env.DUREE_SESSION) || 7,

    /* Règle des mots de passe. */
    motDePasseMin: 8,

    /* Délai de paiement accordé au transitaire après inscription. */
    delaiPaiementJours: Number(process.env.DELAI_PAIEMENT) || 30,

    /* Délai accordé à un transitaire pour répondre à une demande,
       en heures. Passé ce délai la demande expire d'elle-même. */
    delaiReponseHeures: Number(process.env.DELAI_REPONSE) || 48,

    /* Taille maximale d'un justificatif, en mégaoctets. */
    tailleDocumentMaxMo: Number(process.env.TAILLE_DOCUMENT) || 8,

    /* Environnement : 'production' active les cookies sécurisés. */
    environnement: process.env.NODE_ENV || 'developpement',

    /* Secret de signature des cookies. En production il est OBLIGATOIRE :
       sans lui, n'importe qui peut forger une session. */
    secret: process.env.SECRET_SESSION || null
};

/* Hors production on tolère l'absence de secret : on en fabrique un
   éphémère. Au redémarrage, les sessions sont perdues — c'est
   volontaire, cela évite d'avoir un secret deviner par défaut. */
if (!config.secret) {
    if (config.environnement === 'production') {
        throw new Error(
            'SECRET_SESSION est obligatoire en production.\n' +
            'Générez-en un avec : node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
        );
    }
    config.secret = crypto.randomBytes(32).toString('hex');
    console.warn('[config] SECRET_SESSION absent : secret temporaire généré. ' +
        'Les sessions seront invalidées au redémarrage.');
}

config.cookieSecur = config.environnement === 'production';

/* Devise et tarif d'abonnement : la somme est décidée ICI. Le
   montant envoyé par le client n'est plus jamais accepté tel quel. */
config.devise = process.env.DEVISE || 'FCFA';
config.abonnementMensuel = Number(process.env.PRIX_ABONNEMENT) || 5000;

/* Accès gratuit : le paiement de l'abonnement est laissé de côté
   jusqu'à cette date (incluse), le temps de brancher un prestataire.
   Pendant cette période un transitaire est traité comme en règle,
   même si son essai est échu. ACCES_GRATUIT_JUSQU_AU=0 coupe le mode. */
const finAccesGratuit = process.env.ACCES_GRATUIT_JUSQU_AU !== undefined
    ? process.env.ACCES_GRATUIT_JUSQU_AU
    : '2027-01-13';
config.accesGratuitJusquAu = (finAccesGratuit && finAccesGratuit !== '0')
    ? finAccesGratuit : null;
config.accesGratuitActif = function () {
    return !!config.accesGratuitJusquAu &&
        new Date().toISOString().slice(0, 10) <= config.accesGratuitJusquAu;
};

/* Circuit de paiement « démonstration » : sans prestataire réel,
   la confirmation ne peut venir que du client. C'est toléré hors
   production pour les essais, mais INTERDIT en production — il
   faudra un webhook signé du prestataire. Force désactivable avec
   VYR_PAIE_DEMO=0, activable avec VYR_PAIE_DEMO=1. */
config.paiementDemo = process.env.VYR_PAIE_DEMO !== undefined
    ? process.env.VYR_PAIE_DEMO === '1'
    : config.environnement !== 'production';

/* Proxies de confiance pour l'en-tête X-Forwarded-For (limite.js).
   Sans cette liste, n'importe qui peut envoyer l'en-tête et échapper
   au compteur de débit en changeant de valeur à chaque essai.
   Défaut : la boucle locale (proxy sur la même machine).
   'aucun' ignore complètement l'en-tête ; sinon liste d'IP séparées
   par des virgules. */
const proxiesBruts = String(process.env.PROXIES_DE_CONFIANCE || '127.0.0.1,::1');
config.proxiesDeConfiance = new Set(
    proxiesBruts.split(',')
        .map(s => s.trim().replace(/^::ffff:/i, ''))
        .filter(s => s && s.toLowerCase() !== 'aucun')
);

/* Adresse publique du site : sert aux liens envoyés par e-mail
   (réinitialisation du mot de passe). En production, la régler sur
   l'adresse que voient les visiteurs. */
config.urlPublique = (process.env.VYR_URL_PUBLIQUE ||
    ('http://localhost:' + config.port)).replace(/\/+$/, '');

module.exports = config;