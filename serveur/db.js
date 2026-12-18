/* ============================================================
   VyRixcoli — base de données
   ------------------------------------------------------------
   SQLite via le module natif node:sqlite (Node >= 22.5), aucune
   dépendance à compiler. Le fichier vit dans serveur/donnees/ ;
   il n'est jamais servi par le serveur web.

   Toutes les requêtes passent par db.js : aucune SQL n'est écrite
   ailleurs dans le code.
   ============================================================ */

'use strict';

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DOSSIER = path.join(__dirname, 'donnees');
if (!fs.existsSync(DOSSIER)) fs.mkdirSync(DOSSIER, { recursive: true });

const FICHIER = process.env.VYR_BDD || path.join(DOSSIER, 'vyrixcoli.db');

const db = new DatabaseSync(FICHIER);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

/* ============================================================
   SCHÉMA
   ============================================================ */

db.exec(`
/* ---------- Comptes ---------- */
CREATE TABLE IF NOT EXISTS utilisateurs (
    id            TEXT PRIMARY KEY,
    role          TEXT NOT NULL CHECK (role IN ('client','transitaire')),
    nom           TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    telephone     TEXT NOT NULL DEFAULT '',
    pays          TEXT NOT NULL DEFAULT '',
    adresse       TEXT NOT NULL DEFAULT '',
    ville         TEXT NOT NULL DEFAULT '',
    /* 1 = peut ouvrir l'administration du site */
    est_admin     INTEGER NOT NULL DEFAULT 0,
    /* 1 = compte d'une société maritime (espace dédié).
       Le rôle de base reste 'client' : aucun contrôle de rôle existant
       n'est cassé, et le drapeau décide de l'espace affiché. */
    est_maritime  INTEGER NOT NULL DEFAULT 0,
    /* hash bcrypt, jamais le mot de passe en clair */
    mot_de_passe  TEXT NOT NULL,
    actif         INTEGER NOT NULL DEFAULT 1,
    cree_le       TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Profil transitaire ---------- */
CREATE TABLE IF NOT EXISTS transitaires (
    user_id              TEXT PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
    societe              TEXT NOT NULL,
    registre             TEXT NOT NULL DEFAULT '',
    pays_couverts        TEXT NOT NULL DEFAULT '[]',   -- JSON
    modes                TEXT NOT NULL DEFAULT '[]',   -- JSON
    types_colis          TEXT NOT NULL DEFAULT '[]',   -- JSON
    specialites          TEXT NOT NULL DEFAULT '[]',   -- JSON
    statut_verification  TEXT NOT NULL DEFAULT 'en_attente'
                          CHECK (statut_verification IN ('en_attente','verifie','refuse')),
    note_moyenne          REAL NOT NULL DEFAULT 0,
    nombre_avis          INTEGER NOT NULL DEFAULT 0,
    delai_reponse_heures INTEGER NOT NULL DEFAULT 48
);

/* ---------- Abonnement ---------- */
/* statut : essai = délai de paiement en cours, actif = payé,
   suspendu = délai dépassé sans paiement, expire = terme atteint */
CREATE TABLE IF NOT EXISTS abonnements (
    transitaire_id TEXT PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
    statut         TEXT NOT NULL DEFAULT 'essai'
                   CHECK (statut IN ('aucun','essai','actif','suspendu','expire')),
    debut          TEXT,
    fin            TEXT
);

/* ---------- Dossiers ---------- */
/* colis et coordonnees sont des objets : ils sont stockes en JSON
   plutot qu'echappes en colonnes, sinon chaque nouveau champ du
   formulaire impose une migration. Le reste du site lit d.colis.type,
   d.coordonnees.ville… : la forme est preservee a l'identique. */
CREATE TABLE IF NOT EXISTS dossiers (
    id                TEXT PRIMARY KEY,
    numero            TEXT NOT NULL UNIQUE,
    client_id         TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    transitaire_id    TEXT REFERENCES utilisateurs(id) ON DELETE SET NULL,
    colis             TEXT NOT NULL DEFAULT '{}',    -- JSON
    coordonnees       TEXT NOT NULL DEFAULT '{}',    -- JSON
    historique        TEXT NOT NULL DEFAULT '[]',    -- JSON
    avis              TEXT,                          -- JSON ou NULL
    statut            TEXT NOT NULL DEFAULT 'brouillon',
    demande_active_id TEXT,
    cree_le           TEXT NOT NULL DEFAULT (datetime('now')),
    maj_le            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
    id          TEXT PRIMARY KEY,
    dossier_id  TEXT NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    nom         TEXT NOT NULL,
    type        TEXT NOT NULL DEFAULT '',
    taille      INTEGER NOT NULL DEFAULT 0,
    chemin      TEXT NOT NULL DEFAULT '',   -- fichier sur le disque serveur
    cree_le     TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Demandes client → transitaire ---------- */
CREATE TABLE IF NOT EXISTS demandes (
    id             TEXT PRIMARY KEY,
    dossier_id     TEXT NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    transitaire_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    statut         TEXT NOT NULL DEFAULT 'en_attente'
                   CHECK (statut IN ('en_attente','acceptee','refusee','expiree','annulee')),
    motif_refus    TEXT NOT NULL DEFAULT '',
    cree_le        TEXT NOT NULL DEFAULT (datetime('now')),
    rep_le         TEXT
);

CREATE TABLE IF NOT EXISTS dossiers_exclus (
    dossier_id     TEXT NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    transitaire_id TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    PRIMARY KEY (dossier_id, transitaire_id)
);

/* ---------- Messagerie ---------- */
CREATE TABLE IF NOT EXISTS conversations (
    id         TEXT PRIMARY KEY,
    dossier_id TEXT REFERENCES dossiers(id) ON DELETE SET NULL,
    a_id       TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    b_id       TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    maj_le     TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (dossier_id, a_id, b_id)
);

CREATE TABLE IF NOT EXISTS messages (
    id              TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    expediteur_id   TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    texte           TEXT NOT NULL DEFAULT '',
    lu              INTEGER NOT NULL DEFAULT 0,
    cree_le         TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Divers ---------- */
CREATE TABLE IF NOT EXISTS favoris (
    user_id         TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    transitaire_id  TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, transitaire_id)
);

CREATE TABLE IF NOT EXISTS notifications (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    type       TEXT NOT NULL DEFAULT '',
    texte      TEXT NOT NULL DEFAULT '',
    lien       TEXT NOT NULL DEFAULT '',
    lu         INTEGER NOT NULL DEFAULT 0,
    cree_le    TEXT NOT NULL DEFAULT (datetime('now'))
);

/* Demandes de réinitialisation de mot de passe : on ne garde que
   l'empreinte du jeton, jamais le jeton en clair. */
CREATE TABLE IF NOT EXISTS reinitialisations (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    jeton_hash TEXT NOT NULL UNIQUE,
    expire_le  TEXT NOT NULL,
    utilise_le TEXT,
    cree_le    TEXT NOT NULL DEFAULT (datetime('now'))
);

/* Messages du formulaire de contact : enregistrés en base (aucun
   e-mail n'est encore envoyé) et lus depuis l'administration. */
CREATE TABLE IF NOT EXISTS messages_contact (
    id         TEXT PRIMARY KEY,
    nom        TEXT NOT NULL DEFAULT '',
    email      TEXT NOT NULL,
    sujet      TEXT NOT NULL DEFAULT '',
    message    TEXT NOT NULL,
    lu         INTEGER NOT NULL DEFAULT 0,
    cree_le    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS avis (
    id              TEXT PRIMARY KEY,
    transitaire_id  TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    client_id       TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    note            INTEGER NOT NULL CHECK (note BETWEEN 1 AND 5),
    texte           TEXT NOT NULL DEFAULT '',
    cree_le         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS paiements (
    id              TEXT PRIMARY KEY,
    transitaire_id  TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    montant         REAL NOT NULL,
    devise          TEXT NOT NULL,
    mode            TEXT NOT NULL DEFAULT '',
    reference       TEXT NOT NULL DEFAULT '',
    statut          TEXT NOT NULL DEFAULT 'en_attente',
    confirme_le     TEXT,
    cree_le         TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Sessions ---------- */
/* Une ligne par session : le cookie ne contient qu'un jeton
   aléatoire, rien de sensible n'est stocké côté client. */
CREATE TABLE IF NOT EXISTS sessions (
    jeton       TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    ip          TEXT,
    navigateur  TEXT,
    expire_le   TEXT NOT NULL,
    cree_le     TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Devis du transitaire ---------- */
/* statut : envoye = proposé au client, accepte, refuse, annule
   (remplacé par un autre), expire. Aucun argent ne circule ici :
   l'encaissement viendra dans une phase séparée. */
CREATE TABLE IF NOT EXISTS devis (
    id              TEXT PRIMARY KEY,
    dossier_id      TEXT NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    transitaire_id  TEXT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    lignes          TEXT NOT NULL DEFAULT '[]',   -- JSON [{ libelle, montant }]
    total           REAL NOT NULL DEFAULT 0,
    devise          TEXT NOT NULL DEFAULT 'FCFA',
    statut          TEXT NOT NULL DEFAULT 'envoye'
                    CHECK (statut IN ('envoye','accepte','refuse','annule','expire')),
    valide_jusqu_au TEXT,
    cree_le         TEXT NOT NULL DEFAULT (datetime('now')),
    rep_le          TEXT
);

/* ---------- Sociétés maritimes ---------- */
/* Annuaire public : nom, lignes desservies, escales, contact.
   Renseigné depuis l'administration pour l'instant. */
CREATE TABLE IF NOT EXISTS societes_maritimes (
    id       TEXT PRIMARY KEY,
    user_id  TEXT REFERENCES utilisateurs(id) ON DELETE SET NULL,
    nom      TEXT NOT NULL,
    lignes   TEXT NOT NULL DEFAULT '',
    escales  TEXT NOT NULL DEFAULT '',
    contact  TEXT NOT NULL DEFAULT '',
    site     TEXT NOT NULL DEFAULT '',
    cree_le  TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Escales des navires ---------- */
/* Calendrier public : navire, port, arrivée, départ. Renseigné depuis
   l'administration pour l'instant. */
CREATE TABLE IF NOT EXISTS escales_maritimes (
    id      TEXT PRIMARY KEY,
    societe TEXT NOT NULL DEFAULT '',
    navire  TEXT NOT NULL DEFAULT '',
    port    TEXT NOT NULL DEFAULT '',
    arrivee TEXT,
    depart  TEXT,
    note    TEXT NOT NULL DEFAULT '',
    cree_le TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Annonces des compagnies maritimes ---------- */
/* Publiées par l'administration pour l'instant (première version
   simple prévue au document de référence). type :
   arrivee = date prévue / retard, incident = grève, météo,
   disponibilite = le conteneur peut être retiré. */
CREATE TABLE IF NOT EXISTS annonces_maritimes (
    id           TEXT PRIMARY KEY,
    societe      TEXT NOT NULL,
    port         TEXT NOT NULL DEFAULT '',   -- code pays (BJ, TG…)
    type         TEXT NOT NULL DEFAULT 'arrivee'
                 CHECK (type IN ('arrivee','incident','disponibilite')),
    navire       TEXT NOT NULL DEFAULT '',
    message      TEXT NOT NULL DEFAULT '',
    date_annonce TEXT,
    cree_le      TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Journal des actions d'administration ---------- */
/* Qui a fait quoi : vérification, suspension, export, etc. */
CREATE TABLE IF NOT EXISTS journal_admin (
    id       TEXT PRIMARY KEY,
    admin_id TEXT REFERENCES utilisateurs(id) ON DELETE SET NULL,
    action   TEXT NOT NULL,
    cible    TEXT NOT NULL DEFAULT '',
    details  TEXT NOT NULL DEFAULT '',
    cree_le  TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ---------- Réglages du site ---------- */
/* Petites valeurs modifiables depuis l'administration (clé/valeur),
   par exemple la saison affichée sur tout le site. */
CREATE TABLE IF NOT EXISTS reglages (
    cle        TEXT PRIMARY KEY,
    valeur     TEXT NOT NULL DEFAULT '',
    maj_le     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_dossiers_client      ON dossiers(client_id);
CREATE INDEX IF NOT EXISTS idx_dossiers_transitaire ON dossiers(transitaire_id);
CREATE INDEX IF NOT EXISTS idx_demandes_transitaire ON demandes(transitaire_id, statut);
CREATE INDEX IF NOT EXISTS idx_messages_conv        ON messages(conversation_id, cree_le);
CREATE INDEX IF NOT EXISTS idx_notifs_user          ON notifications(user_id, cree_le);
CREATE INDEX IF NOT EXISTS idx_sessions_user        ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_devis_dossier        ON devis(dossier_id, cree_le);
CREATE INDEX IF NOT EXISTS idx_annonces_port        ON annonces_maritimes(port, cree_le);
CREATE INDEX IF NOT EXISTS idx_journal_admin        ON journal_admin(cree_le);
`);

/* ============================================================
   MIGRATIONS
   ------------------------------------------------------------
   CREATE TABLE IF NOT EXISTS ne modifie jamais une table déjà
   créée : les colonnes ajoutées par la suite le sont ici, une
   par une, seulement si elles manquent.
   ============================================================ */

(function migrerDossiers() {
    let colonnes = [];
    try {
        colonnes = db.prepare('PRAGMA table_info(dossiers)').all().map(c => c.name);
    } catch (e) {
        /* Repli : si la requête n'est pas exécutable telle quelle,
           on tente l'ajout direct et on ignore « déjà là ». */
        colonnes = [];
    }
    function ajouterColonne(nom, sql) {
        if (colonnes.length && colonnes.indexOf(nom) >= 0) return;
        try {
            db.exec(sql);
        } catch (e) {
            if (!/duplicate column/i.test(String(e.message))) throw e;
        }
    }
    /* Fenêtres de livraison (serveur/estimation.js) : la date de
       commande + le trajet donnent une fin prévue ; le chrono de la
       page suivi est décompté JUSQU'À cette date, jamais local. */
    ajouterColonne('date_prevue_debut', 'ALTER TABLE dossiers ADD COLUMN date_prevue_debut TEXT');
    ajouterColonne('date_prevue_fin', 'ALTER TABLE dossiers ADD COLUMN date_prevue_fin TEXT');
    /* Régime douanier : le code proposé selon l'intention du client,
       puis la date à laquelle le transitaire l'a confirmé. */
    ajouterColonne('regime', 'ALTER TABLE dossiers ADD COLUMN regime TEXT');
    ajouterColonne('regime_confirme_le', 'ALTER TABLE dossiers ADD COLUMN regime_confirme_le TEXT');
})();

/* Colonnes ajoutées après la première version : le profil complet
   (adresse, ville) et le droit d'ouvrir l'administration. */
(function migrerUtilisateurs() {
    let colonnes = [];
    try {
        colonnes = db.prepare('PRAGMA table_info(utilisateurs)').all().map(c => c.name);
    } catch (e) {
        colonnes = [];
    }
    function ajouterColonne(nom, sql) {
        if (colonnes.length && colonnes.indexOf(nom) >= 0) return;
        try {
            db.exec(sql);
        } catch (e) {
            if (!/duplicate column/i.test(String(e.message))) throw e;
        }
    }
    ajouterColonne('adresse', "ALTER TABLE utilisateurs ADD COLUMN adresse TEXT NOT NULL DEFAULT ''");
    ajouterColonne('ville', "ALTER TABLE utilisateurs ADD COLUMN ville TEXT NOT NULL DEFAULT ''");
    ajouterColonne('est_admin', 'ALTER TABLE utilisateurs ADD COLUMN est_admin INTEGER NOT NULL DEFAULT 0');
    ajouterColonne('est_maritime', 'ALTER TABLE utilisateurs ADD COLUMN est_maritime INTEGER NOT NULL DEFAULT 0');
})();

/* Adresse IP et navigateur des sessions : servent à repérer une
   connexion depuis une nouvelle adresse. */
(function migrerSessions() {
    let colonnes = [];
    try {
        colonnes = db.prepare('PRAGMA table_info(sessions)').all().map(c => c.name);
    } catch (e) {
        colonnes = [];
    }
    function ajouter(nom, sql) {
        if (colonnes.length && colonnes.indexOf(nom) >= 0) return;
        try {
            db.exec(sql);
        } catch (e) {
            if (!/duplicate column/i.test(String(e.message))) throw e;
        }
    }
    ajouter('ip', 'ALTER TABLE sessions ADD COLUMN ip TEXT');
    ajouter('navigateur', 'ALTER TABLE sessions ADD COLUMN navigateur TEXT');
})();

/* Lien entre une société maritime et son compte de connexion. */
(function migrerSocietesMaritimes() {
    let colonnes = [];
    try {
        colonnes = db.prepare('PRAGMA table_info(societes_maritimes)').all().map(c => c.name);
    } catch (e) {
        colonnes = [];
    }
    if (colonnes.length && colonnes.indexOf('user_id') < 0) {
        try {
            db.exec('ALTER TABLE societes_maritimes ADD COLUMN user_id TEXT');
        } catch (e) {
            if (!/duplicate column/i.test(String(e.message))) throw e;
        }
    }
})();

/* ============================================================
   Raccourcis
   ============================================================ */

/* Prépare une requête réutilisable. */
function requete(sql) {
    return db.prepare(sql);
}

/* Les paramètres ne sont PLUS insérés dans le texte de la requête :
   ils sont liés par SQLite (prepared statement). Le texte et la
   donnée ne se mélangent jamais, ce qui ferme l'injection SQL.

   Seuls les scalaires sont acceptés. Un tableau ou un objet — c'est
   par là que passait l'attaque : un JSON du type
   { "demandeActiveId": ["(SELECT …)"] } serait converti en SQL non
   quoté — est refusé avec une erreur explicite. */
function normaliserParametre(valeur, indice) {
    if (valeur === null || valeur === undefined) return null;
    const t = typeof valeur;
    if (t === 'string') return valeur;
    if (t === 'number') return Number.isFinite(valeur) ? valeur : null;
    if (t === 'bigint') return valeur;
    if (t === 'boolean') return valeur ? 1 : 0;
    if (valeur instanceof Uint8Array) return valeur;
    throw new TypeError('Paramètre SQL n°' + (indice + 1) +
        ' refusé : type ' + (Array.isArray(valeur) ? 'tableau' : t) +
        ' non autorisé.');
}

/* Un paramètre par « ? » ; s'il en manque, NULL (comme avant) ;
   s'il en reste, ils sont ignorés. */
function liaison(sql, params) {
    const nombre = (sql.match(/\?/g) || []).length;
    const sortie = [];
    for (let i = 0; i < nombre; i++) {
        sortie.push(normaliserParametre(params[i], i));
    }
    return sortie;
}

function tout(sql, ...params) {
    return db.prepare(sql).all(...liaison(sql, params));
}

function un(sql, ...params) {
    return db.prepare(sql).get(...liaison(sql, params));
}

function executer(sql, ...params) {
    return db.prepare(sql).run(...liaison(sql, params));
}

/* Exécute une fonction dans une transaction : tout est validé,
   ou rien ne l'est. */
function transaction(fn) {
    db.exec('BEGIN');
    try {
        const r = fn();
        db.exec('COMMIT');
        return r;
    } catch (e) {
        db.exec('ROLLBACK');
        throw e;
    }
}

module.exports = { db, tout, un, executer, transaction, requete, FICHIER };