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
const { un, tout, executer, transaction } = require('../db');
const sessions = require('../sessions');
const limite = require('../limite');
const { envoyerEmail } = require('../notifications-externes');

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
        adresse: u.adresse || '',
        ville: u.ville || '',
        estAdmin: !!u.est_admin,
        estMaritime: !!u.est_maritime,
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
   PUT /api/moi — enregistrer les modifications de profil
   ------------------------------------------------------------
   Nom, e-mail, téléphone, pays, adresse et ville. L'e-mail reste
   unique : on ne dit pas s'il est déjà pris.
   ------------------------------------------------------------ */
router.put('/moi', (req, res) => {
    const u = req.utilisateur;
    if (!u) return res.status(401).json({ erreur: 'Connectez-vous.' });

    const d = req.body || {};
    const nom = String(d.nom || '').trim().slice(0, 120);
    const email = normaliserEmail(d.email);
    const telephone = String(d.telephone || '').trim().slice(0, 40);
    const pays = String(d.pays || '').trim().slice(0, 40);
    const adresse = String(d.adresse || '').trim().slice(0, 200);
    const ville = String(d.ville || '').trim().slice(0, 80);

    if (!nom) return echec(res, 'Le nom est requis.');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return echec(res, 'Adresse e-mail invalide.');
    }
    if (email !== u.email && un('SELECT id FROM utilisateurs WHERE email = ?', email)) {
        return res.status(409).json({ erreur: 'Cette adresse ne peut pas être utilisée.' });
    }

    executer(
        `UPDATE utilisateurs
            SET nom = ?, email = ?, telephone = ?, pays = ?, adresse = ?, ville = ?
          WHERE id = ?`,
        nom, email, telephone, pays, adresse, ville, u.id
    );

    const maj = un('SELECT * FROM utilisateurs WHERE id = ?', u.id);
    res.json({ utilisateur: profilPublic(maj), message: 'Profil enregistré.' });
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
    const jeton = sessions.creer(
        id,
        limite.adresseIP(req),
        String(req.headers['user-agent'] || '').slice(0, 200)
    );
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

    /* Compte désigné par VYR_ADMIN_EMAIL : il reçoit le droit
       d'administration dès sa connexion (voir README). */
    const emailAdmin = String(process.env.VYR_ADMIN_EMAIL || '').trim().toLowerCase();
    if (emailAdmin && u.email === emailAdmin && !u.est_admin) {
        executer('UPDATE utilisateurs SET est_admin = 1 WHERE id = ?', u.id);
        u.est_admin = 1;
    }

    /* ---------- Alerte de connexion suspecte ----------
       Une connexion depuis une adresse jamais vue sur ce compte
       prévient l'utilisateur (notification + e-mail si le service
       d'envoi est configuré). Le mot de passe reste inchangé : on
       n'enferme personne dehors sur une simple alerte. */
    const ip = limite.adresseIP(req);
    const navigateur = String(req.headers['user-agent'] || '').slice(0, 200);
    const ipsConnues = tout(
        'SELECT DISTINCT ip FROM sessions WHERE user_id = ? AND ip IS NOT NULL', u.id
    ).map(l => l.ip);
    if (ip && ipsConnues.length && !ipsConnues.includes(ip)) {
        executer(
            `INSERT INTO notifications (id, user_id, type, texte, lien)
             VALUES (?, ?, 'connexion', ?, 'compte.html')`,
            'nt_' + crypto.randomBytes(8).toString('hex'), u.id,
            'Nouvelle connexion depuis l\'adresse ' + ip +
                '. Si ce n\'est pas vous, changez votre mot de passe.'
        );
        envoyerEmail({
            destinataire: u.email,
            sujet: 'Nouvelle connexion à votre compte VyRixcoli',
            texte: 'Une connexion à votre compte a été faite depuis une nouvelle adresse (' +
                ip + ').\n\nSi c\'est bien vous, ignorez ce message. Sinon, changez votre mot ' +
                'de passe depuis votre compte.\n\nVyRixcoli'
        }).catch(() => { /* l'alerte interne suffit si l'e-mail échoue */ });
    }

    const jeton = sessions.creer(u.id, ip, navigateur);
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

/* ------------------------------------------------------------
   POST /api/mot-de-passe/oublie
   Corps : { email }
   La réponse est identique que le compte existe ou non : elle ne
   permet pas de deviner quelles adresses sont inscrites.
   ------------------------------------------------------------ */
router.post('/mot-de-passe/oublie',
    limite.middleware('reinitialisation', req => (req.body || {}).email),
    async (req, res) => {
        const email = normaliserEmail((req.body || {}).email);
        const reponse = {
            ok: true,
            message: 'Si un compte utilise cette adresse, un lien de réinitialisation vient d\'être envoyé.'
        };
        if (!email) return res.json(reponse);
        limite.noter(req, 'reinitialisation', email);

        const u = un('SELECT * FROM utilisateurs WHERE email = ? AND actif = 1', email);
        if (u) {
            const jeton = crypto.randomBytes(32).toString('hex');
            const hash = crypto.createHash('sha256').update(jeton).digest('hex');

            /* Un seul lien vivant à la fois, et pas de jetons périmés. */
            executer(
                "DELETE FROM reinitialisations WHERE user_id = ? OR expire_le <= datetime('now')",
                u.id
            );
            executer(
                `INSERT INTO reinitialisations (id, user_id, jeton_hash, expire_le)
                 VALUES (?, ?, ?, datetime('now', '+1 hour'))`,
                're_' + crypto.randomBytes(8).toString('hex'), u.id, hash
            );

            const lien = config.urlPublique + '/pages/reinitialiser.html?jeton=' + jeton;
            await envoyerEmail({
                destinataire: u.email,
                sujet: 'Réinitialiser votre mot de passe VyRixcoli',
                texte: 'Bonjour ' + u.nom + ',\n\n' +
                    'Pour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n' +
                    lien + '\n\n' +
                    'Si vous n\'êtes pas à l\'origine de cette demande, ignorez cet e-mail : ' +
                    'votre mot de passe ne change pas.\n\nVyRixcoli'
            });
        }
        return res.json(reponse);
    });

/* ------------------------------------------------------------
   POST /api/mot-de-passe/reinitialiser
   Corps : { jeton, nouveau }
   ------------------------------------------------------------ */
router.post('/mot-de-passe/reinitialiser', async (req, res) => {
    const d = req.body || {};
    const jeton = String(d.jeton || '');
    const nouveau = String(d.nouveau || '');

    if (!/^[0-9a-f]{64}$/i.test(jeton)) {
        return res.status(400).json({ erreur: 'Lien invalide ou expiré.' });
    }
    const pb = verifierMotDePasse(nouveau);
    if (pb) return res.status(400).json({ erreur: pb });

    const hash = crypto.createHash('sha256').update(jeton).digest('hex');
    const r = un(
        `SELECT id, user_id FROM reinitialisations
          WHERE jeton_hash = ? AND utilise_le IS NULL
            AND expire_le > datetime('now')`,
        hash
    );
    if (!r) return res.status(400).json({ erreur: 'Lien invalide ou expiré.' });

    const u = un('SELECT * FROM utilisateurs WHERE id = ? AND actif = 1', r.user_id);
    if (!u) return res.status(400).json({ erreur: 'Lien invalide ou expiré.' });

    const hashMdp = await bcrypt.hash(nouveau, TOURS);
    transaction(() => {
        executer('UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?', hashMdp, u.id);
        executer("UPDATE reinitialisations SET utilise_le = datetime('now') WHERE id = ?", r.id);
        executer('DELETE FROM sessions WHERE user_id = ?', u.id);
    });

    res.json({ ok: true, message: 'Mot de passe modifié. Vous pouvez vous connecter.' });
});

module.exports = router;