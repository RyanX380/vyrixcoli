/* ============================================================
   VyRixcoli — limitation de débit
   ------------------------------------------------------------
   Sans cela, /api/connexion accepte mille essais de mots de passe
   par seconde et par adresse : c'est la première porte d'entrée d'un
   service public.

   Règles appliquées :
   - deux compteurs par IP : un global, et un par adresse visée ;
   - fenêtre glissante, pas un compteur remis à zéro chaque minute
     (sinon on vide la limite enattacks à cheval sur la bascule) ;
   - les échecs sont comptés, pas les succès : un utilisateur qui se
     trompe deux fois puis réussit ne doit pas être bloqué ;
   - les compteurs expirent tout seuls, pas de tâche de fond.

   En mémoire : cela couvre un serveur à un seul processus, ce qui est
   le cas ici. Avec plusieurs instances, il faudra Redis — le point
   d'entrée est unique (autoriser()), le changement reste local.
   ============================================================ */

'use strict';

const config = require('./config');

/* Fenêtre et seuils par type de route.

   Pourquoi les limites par IP sont generous : au Sénégal et au Bénin,
   les opérateurs mobiles utilisent massivement le partage d'adresse
   (CGNAT). Des dizaines d'abonnés légitimes peuvent partager une seule
   adresse IP publique. Un seuil trop bas sur l'IP bannirait des gens
   qui n'ont rien fait — c'est pire que le problème qu'on cherche à
   régler.

   La protection qui compte vraiment est le compteur par cible : il
   vise une adresse e-mail précise, et un attaquant ne peut pas y
   échapper en changeant de connexion. */

const REGLES = {
    connexion:   { fenetreMs: 15 * 60 * 1000, maxParIp: 40, maxParCible: 8 },
    inscription: { fenetreMs: 60 * 60 * 1000,  maxParIp: 30, maxParCible: 3 },
    /* Calculateur public de délai (GET /api/estimation) : aucune
       cible à protéger, seulement le CPU. Seuil élevé pour ne pas
       bloquer le partage d'adresse (CGNAT) des opérateurs mobiles. */
    estimation:  { fenetreMs: 15 * 60 * 1000, maxParIp: 120 },
    /* Formulaire de contact : peu d'envois par heure, par IP et par
       adresse e-mail visée. */
    contact:     { fenetreMs: 60 * 60 * 1000, maxParIp: 20, maxParCible: 5 },
    /* Demandes de réinitialisation : on ne veut pas qu'un inconnu
       inonde une boîte aux lettres, ni qu'il sonde les adresses. */
    reinitialisation: { fenetreMs: 60 * 60 * 1000, maxParIp: 20, maxParCible: 5 }
};

/* ip -> { essais: [horodatages…] } */
const parIp = new Map();
/* ip + cible -> { essais: [horodatages…] } */
const parCible = new Map();

let dernierNettoyage = Date.now();

function nettoyer(maintenant) {
    /* Balayage toutes les 5 minutes : sans cela les Map grossiraient
       indéfiniment avec les visiteurs partis. */
    if (maintenant - dernierNettoyage < 5 * 60 * 1000) return;
    dernierNettoyage = maintenant;

    for (const [cle, v] of parIp) {
        v.garder(maintenant);
        if (!v.essais.length) parIp.delete(cle);
    }
    for (const [cle, v] of parCible) {
        v.garder(maintenant);
        if (!v.essais.length) parCible.delete(cle);
    }
}

function fenetre(map, cle, duree, maintenant) {
    let v = map.get(cle);
    if (!v) { v = { essais: [] }; map.set(cle, v); }
    v.garder = function (t) {
        /* Fenêtre glissante : on retire ce qui est sorti, pas ce qui
           a échoué à un compteur de période. */
        let i = 0;
        while (i < this.essais.length && this.essais[i] <= t - duree) i++;
        if (i) this.essais = this.essais.slice(i);
    };
    v.garder(maintenant);
    return v;
}

/* Adresse du client. L'en-tête X-Forwarded-For n'est lu que si la
   connexion elle-même vient d'un proxy de confiance (config.js :
   PROXIES_DE_CONFIANCE). Sinon n'importe qui l'envoie avec la valeur
   de son choix et vide le compteur à chaque essai — la protection de
   débit ne servirait à rien.

   Derrière un proxy sur la même machine (cas par défaut), l'en-tête
   fait foi : c'est lui qui porte l'adresse réelle du visiteur. */
/* L'adresse appartient-elle au bloc IPv4 « a.b.c.d/nn » ? */
function dansBlocIPv4(adresse, bloc) {
    const morceaux = String(bloc || '').split('/');
    const base = morceaux[0];
    const bits = Number(morceaux[1]);
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(adresse) ||
        !/^\d+\.\d+\.\d+\.\d+$/.test(base) ||
        !(bits >= 0 && bits <= 32)) return false;

    const enNombre = (ip) => ip.split('.').reduce((n, o) => (n * 256) + Number(o), 0) >>> 0;
    if (bits === 0) return true;
    const masque = (0xFFFFFFFF << (32 - bits)) >>> 0;
    return (enNombre(adresse) & masque) === (enNombre(base) & masque);
}

function proxieDeConfiance(adresse) {
    if (!adresse) return false;
    const a = String(adresse).replace(/^::ffff:/i, '');
    if (config.proxiesDeConfiance.has(a)) return true;
    /* Un bloc CIDR (ex. 10.0.0.0/8) couvre le réseau privé d'un hébergeur
       dont les adresses changent d'un déploiement à l'autre. */
    for (const entree of config.proxiesDeConfiance) {
        if (entree.indexOf('/') >= 0 && dansBlocIPv4(a, entree)) return true;
    }
    return false;
}

function adresseIP(req) {
    const direct = req.socket ? req.socket.remoteAddress : 'inconnu';
    const fwd = req.headers['x-forwarded-for'];
    if (fwd && proxieDeConfiance(direct)) {
        const ip = String(fwd).split(',')[0].trim().replace(/^::ffff:/i, '');
        if (ip) return ip;
    }
    return direct || 'inconnu';
}

/**
 * Vérifie qu'une requête a le droit de tenter.
 * @returns {null} si c'est autorisé, sinon un objet { raison, reessaiDans }
 */
function autorise(req, type, cible) {
    const regle = REGLES[type];
    if (!regle) return null;

    const maintenant = Date.now();
    nettoyer(maintenant);

    const ip = adresseIP(req);

    const fIp = fenetre(parIp, ip, regle.fenetreMs, maintenant);
    if (fIp.essais.length >= regle.maxParIp) {
        return {
            raison: 'Trop de tentatives depuis cette connexion. Réessayez dans quelques minutes.',
            reessaiDans: secondes(fIp.essais[0], regle.fenetreMs, maintenant),
            portee: 'ip'
        };
    }

    /* Le compteur par cible est ce qui protège vraiment un compte
       précis : l'attaquant peut changer d'adresse, il ne peut pas
       changer d'e-mail. */
    if (cible) {
        const cle = ip + '|' + String(cible).toLowerCase();
        const fC = fenetre(parCible, cle, regle.fenetreMs, maintenant);
        if (fC.essais.length >= regle.maxParCible) {
            return {
                raison: 'Trop de tentatives pour ce compte. Réessayez dans quelques minutes.',
                reessaiDans: secondes(fC.essais[0], regle.fenetreMs, maintenant),
                portee: 'cible'
            };
        }
    }

    return null;
}

/** Enregistre un échec. */
function noterEchec(req, type, cible) {
    noter(req, type, cible);
}

/** Enregistre une tentative.

    Pour la connexion, seul l'échec compte : un utilisateur qui se
    trompe deux fois puis réussit ne doit pas être puni.

    Pour l'inscription, c'est l'inverse — **toute** tentative compte,
    parce que créer des comptes en rafale est justement l'abus à
    feared, que la tentative réussisse ou non. */
function noter(req, type, cible) {
    const regle = REGLES[type];
    if (!regle) return;
    const maintenant = Date.now();
    const ip = adresseIP(req);
    fenetre(parIp, ip, regle.fenetreMs, maintenant).essais.push(maintenant);
    if (cible) {
        const cle = ip + '|' + String(cible).toLowerCase();
        fenetre(parCible, cle, regle.fenetreMs, maintenant).essais.push(maintenant);
    }
}

/** Un essai réussi ne doit pas être compté, et réinitialise l'aiguillage. */
function noterSucces(req, type, cible) {
    const regle = REGLES[type];
    if (!regle) return;
    const ip = adresseIP(req);
    parIp.delete(ip);
    if (cible) parCible.delete(ip + '|' + String(cible).toLowerCase());
}

function secondes(plusAncien, duree, maintenant) {
    return Math.max(1, Math.ceil((plusAncien + duree - maintenant) / 1000));
}

/** Middleware prêt à poser sur une route. */
function middleware(type, cibleDepuisBody) {
    return function (req, res, next) {
        const cible = cibleDepuisBody ? cibleDepuisBody(req) : null;
        const blocage = autorise(req, type, cible);
        if (blocage) {
            res.set('Retry-After', String(blocage.reessaiDans));
            return res.status(429).json({
                erreur: blocage.raison,
                reessaiDans: blocage.reessaiDans
            });
        }
        next();
    };
}

/* Utile aux tests et au diagnostic. */
function etat() {
    return {
        adressesSuivies: parIp.size,
        ciblesSuivies: parCible.size,
        regles: REGLES
    };
}

function reinitialiser() {
    parIp.clear();
    parCible.clear();
}

module.exports = { autorise, noter, noterEchec, noterSucces, middleware, etat, reinitialiser, REGLES, adresseIP };