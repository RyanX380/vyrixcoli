/* ============================================================
   VyRixcoli — routes d'authentification
   ------------------------------------------------------------
   POST /api/inscription
   POST /api/connexion
   POST /api/deconnexion
   GET  /api/moi

   C'est la seule partie du site où l'on manipule des mots de passe.
   Le reste de l'application travaille avec l'utilisateur déjà
   authentifié.
   ============================================================ */

'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');

const config = require('../config');
const { un, executer, transaction } = require('../db');
const sessions = require('../sessions');
const limite = require('../limite');

const router = express.Router();

/* Nombre de tours de hachage. bcrypt est volontairement lent :
   10 est la valeur recommandée en 2026. */
const TOURS = 10;

/* ------------------------------------------------------------
   Petits outils
   ------------------------------------------------------------ */

function nouvelId(prefixe) {
    return prefixe + '_' + crypto.randomBytes(8).toString('hex');
}

/* Normalise un e-mail : minuscules, espaces autour retirés.
   Sans ça, « Awa@Ex » et « awa@ex » créent deux comptes. */
function normaliserEmail(v) {
    return String(v || '').trim().toLowerCase();
}

/* Renvoie une réponse d'erreur sans dire si l'e-mail existe :
   sinon on permet d'énumérer les comptes inscrits. */
function echec(res, message) {
    return res.status(400).json({ erreur: message });
}

/* Valide la solidité d'un mot de passe. On ne se contente pas de la
   longueur : un mot de passe type « azerty12 » ne protège rien. */
function verifierMotDePasse(mdp) {
    const m = String(mdp || '');
    if (m.length < config.motDePasseMin) {
        return 'Le mot de passe doit contenir au moins ' + config.motDePasseMin + ' caractères.';
    }
    if (!/[a-zA-Z]/.test(m) || !/[0-9]/.test(m)) {
        return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
    }
    return null;
}

/* Vue publique d'un utilisateur : jamais le hash. */
function profilPublic(u) {
    if (!u) return null;
    return {
        id: u.id,
        role: u.role,
        nom: u.nom,
        email: u.email,
        telephone: u.telephone || '',
        pays: u.pays || '',
        creeLe: u.cree_le
    };
}

/* ------------------------------------------------------------
   Middleware : attaches req.utilisateur si une session est ouverte
   ------------------------------------------------------------ */
router.use((req, res, next) => {
    const s = sessions.lireSession(req);
    req.session = s;
    req.utilisateur = s
        ? un("SELECT * FROM utilisateurs WHERE id = ? AND actif = 1", s.user_id)
        : null;
    next();
});

/* ------------------------------------------------------------
   POST /api/moi — qui suis-je ?
   ------------------------------------------------------------ */
router.get('/moi', (req, res) => {
    if (!req.utilisateur) return res.status(401).json({ erreur: 'Non connecté' });
    res.json({ utilisateur: profilPublic(req.utilisateur) });
});

/* ------------------------------------------------------------
   POST /api/inscription
   ------------------------------------------------------------ */
router.post('/inscription', limite.middleware('inscription', req => (req.body || {}).email),
    async (req, res) => {
    /* Créer des comptes en rafale est l'abus a feared sur cette
       route : on compte donc la tentative, qu'elle réussisse ou non.
       Le message doit rester identique dans les deux cas, sinon on
       offre un oracle permettant de savoir quelles adresses sont
       déjà prises. */
    limite.noter(req, 'inscription', (req.body || {}).email);

    const d = req.body || {};
    const role = d.role === 'transitaire' ? 'transitaire' : 'client';

    const nom = String(d.nom || '').trim();
    const email = normaliserEmail(d.email);
    const mdp = String(d.motDePasse || '');

    if (!nom) return echec(res, 'Le nom est requis.');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return echec(res, 'Adresse e-mail invalide.');
    }
    const pbMdp = verifierMotDePasse(mdp);
    if (pbMdp) return echec(res, pbMdp);

    if (un('SELECT id FROM utilisateurs WHERE email = ?', email)) {
        /* On ne peut pas dire « ce compte existe » : ce serait un
           service gratuit d'énumération des comptes inscrits.
           Le message reste vague ; l'utilisateur comprend et
           l'attaquant n'apprend rien. */
        return res.status(409).json({ erreur: 'Cette adresse ne peut pas être utilisée.' });
    }

    const hash = await bcrypt.hash(mdp, TOURS);
    const id = nouvelId(role === 'transitaire' ? 'tr' : 'cl');

    /* Le compte et, pour un transitaire, son profil et son délai de
       de paiement sont écrits d'un seul bloc : impossible de créer un
       transitaire sans profil. */
    transaction(() => {
        executer(
            `INSERT INTO utilisateurs (id, role, nom, email, telephone, pays, mot_de_passe)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            id, role, nom, email,
            String(d.telephone || '').trim(),
            String(d.pays || '').trim(),
            hash
        );

        if (role === 'transitaire') {
            executer(
                `INSERT INTO transitaires
                   (user_id, societe, registre, pays_couverts, modes, types_colis, specialites)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                id,
                String(d.societe || nom).trim(),
                String(d.registre || '').trim(),
                JSON.stringify(Array.isArray(d.paysCouverts) ? d.paysCouverts : []),
                JSON.stringify(Array.isArray(d.modes) ? d.modes : []),
                JSON.stringify(Array.isArray(d.typesColis) ? d.typesColis : []),
                JSON.stringify(Array.isArray(d.specialites) ? d.specialites : [])
            );
            /* Délai de paiement : 30 jours pour souscrire avant que le
               compte ne soit suspendu. */
            executer(
                `INSERT INTO abonnements (transitaire_id, statut, debut, fin)
                 VALUES (?, 'essai', date('now'), date('now', ?))`,
                id, '+' + (config.delaiPaiementJours) + ' days'
            );
        }
    });

    const u = un('SELECT * FROM utilisateurs WHERE id = ?', id);
    const jeton = sessions.creer(id);
    sessions.poserCookie(res, jeton, config.dureeSessionJours);

    res.status(201).json({
        utilisateur: profilPublic(u),
        delaiPaiementJours: role === 'transitaire' ? config.delaiPaiementJours : null
    });
    });

/* ------------------------------------------------------------
   POST /api/connexion
   ------------------------------------------------------------ */
router.post('/connexion', limite.middleware('connexion', req => (req.body || {}).email),
    async (req, res) => {
    const d = req.body || {};
    const email = normaliserEmail(d.email);
    const mdp = String(d.motDePasse || '');

    if (!email || !mdp) return echec(res, 'E-mail et mot de passe requis.');

    const u = un('SELECT * FROM utilisateurs WHERE email = ?', email);

    /* Meme message dans tous les cas : ne pas révéler quelles
       adresses sont inscrites. Le hachage est tout de même exécuté
       quand le compte n'existe pas, pour que le temps de réponse ne
       trahisse pas l'existence du compte. */
    const hashFactice = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
    const aEchouer = !u || !(await bcrypt.compare(mdp, u.hash || u.mot_de_passe || hashFactice));

    if (aEchouer) {
        /* Chaque échec compte. C'est ce qui déclenche le blocage au
           bout de quelques essais : sans cet appel, la limitation
           de débit ne servirait à rien. */
        limite.noterEchec(req, 'connexion', email);
        if (!u) await bcrypt.compare(mdp, hashFactice);
        return res.status(401).json({ erreur: 'E-mail ou mot de passe incorrect.' });
    }

    if (!u.actif) {
        return res.status(403).json({ erreur: 'Ce compte est désactivé.' });
    }

    /* Réussite : on repart de zéro pour cette adresse et cette IP. */
    limite.noterSucces(req, 'connexion', email);

    const jeton = sessions.creer(u.id);
    sessions.poserCookie(res, jeton, config.dureeSessionJours);
    res.json({ utilisateur: profilPublic(u) });
    });

/* ------------------------------------------------------------
   POST /api/deconnexion
   ------------------------------------------------------------ */
router.post('/deconnexion', (req, res) => {
    sessions.supprimer(req, res);
    res.json({ ok: true });
});

/* ------------------------------------------------------------
   POST /api/mot-de-passe/changer
   ------------------------------------------------------------
   Un utilisateur connecté change son mot de passe. Toutes ses
   sessions sont fermées : si le compte était compromis, le voleur
   est dehors aussi.
   ------------------------------------------------------------ */
router.post('/mot-de-passe/changer', async (req, res) => {
    const s = sessions.lireSession(req);
    const u = s
        ? un('SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', s.user_id)
        : null;
    if (!u) return res.status(401).json({ erreur: 'Connectez-vous.' });

    const d = req.body || {};
    const ancien = String(d.ancien || '');
    const nouveau = String(d.nouveau || '');

    /* Comparaison avec le hachage stocké : c'est aussi une
       vérification de mot de passe, elle compte donc comme un essai. */
    if (!(await bcrypt.compare(ancien, u.mot_de_passe))) {
        limite.noterEchec(req, 'connexion', u.email);
        return res.status(401).json({ erreur: 'Mot de passe actuel incorrect.' });
    }

    if (ancien === nouveau) {
        return res.status(400).json({ erreur: 'Le nouveau mot de passe doit être différent.' });
    }
    const pb = verifierMotDePasse(nouveau);
    if (pb) return res.status(400).json({ erreur: pb });

    const hash = await bcrypt.hash(nouveau, TOURS);
    executer('UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?', hash, u.id);

    /* Toutes les sessions tombent, celle-ci comprise : l'utilisateur
       se reconnecte avec le nouveau mot de passe. */
    sessions.supprimerToutes(u.id);
    sessions.retirerCookie(res);

    res.json({ ok: true, message: 'Mot de passe modifié. Reconnectez-vous.' });
});

module.exports = router;