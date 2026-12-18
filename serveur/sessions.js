/* ============================================================
   VyRixcoli — sessions
   ------------------------------------------------------------
   Le cookie ne contient qu'un jeton aléatoire de 256 bits. Tout le
   reste (qui est connecté, depuis quand) reste sur le serveur.

   Choix importants :
   - httpOnly : le JavaScript de la page ne peut pas lire le cookie,
     une faille XSS ne vole donc pas la session.
   - sameSite : 'lax' bloque l'envoi du cookie lors d'une requête
     venue d'un autre site (protection CSRF de base).
   - Les sessions expirées sont purgées à la volée.
   ============================================================ */

'use strict';

const crypto = require('node:crypto');
const { tout, un, executer } = require('./db');
const config = require('./config');

const NOM_COOKIE = 'vy_session';
const MS_JOUR = 86400000;

/* ------------------------------------------------------------
   Lecture et écriture du cookie
   ------------------------------------------------------------ */

/* Analyse l'en-tête Cookie à la main : trois lignes, et cela évite
   une dépendance de plus. */
function lireCookies(req) {
    const brut = req.headers.cookie;
    if (!brut) return {};
    const out = {};
    for (const morceau of brut.split(';')) {
        const i = morceau.indexOf('=');
        if (i < 0) continue;
        const nom = morceau.slice(0, i).trim();
        const val = morceau.slice(i + 1).trim();
        if (nom) out[nom] = decodeURIComponent(val);
    }
    return out;
}

function poserCookie(res, jeton, jours) {
    const parties = [
        NOM_COOKIE + '=' + encodeURIComponent(jeton),
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        'Max-Age=' + Math.floor(jours * MS_JOUR)
    ];
    if (config.cookieSecur) parties.push('Secure');
    res.append('Set-Cookie', parties.join('; '));
}

function retirerCookie(res) {
    const parties = [NOM_COOKIE + '=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
    if (config.cookieSecur) parties.push('Secure');
    res.append('Set-Cookie', parties.join('; '));
}

/* ------------------------------------------------------------
   Cycle de vie
   ------------------------------------------------------------ */

function purger() {
    executer("DELETE FROM sessions WHERE expire_le < datetime('now')");
}

function creer(userId, ip, navigateur) {
    purger();
    const jeton = crypto.randomBytes(32).toString('hex');
    const jours = config.dureeSessionJours;
    executer(
        `INSERT INTO sessions (jeton, user_id, ip, navigateur, expire_le)
         VALUES (?, ?, ?, ?, datetime('now', ?))`,
        jeton, userId, ip || null, navigateur || null, '+' + jours + ' days'
    );
    return jeton;
}

function lireJeton(req) {
    return lireCookies(req)[NOM_COOKIE] || null;
}

/* Renvoie la session rattachée à la requête, ou null. */
function lireSession(req) {
    const jeton = lireJeton(req);
    if (!jeton) return null;
    const s = un(
        "SELECT s.jeton, s.user_id, s.expire_le FROM sessions s WHERE s.jeton = ? AND s.expire_le > datetime('now')",
        jeton
    );
    if (!s) return null;
    return s;
}

function supprimer(req, res) {
    const jeton = lireJeton(req);
    if (jeton) executer('DELETE FROM sessions WHERE jeton = ?', jeton);
    retirerCookie(res);
}

/* Supprime toutes les sessions d'un compte : à utiliser quand on
   change un mot de passe ou qu'on suspend quelqu'un. */
function supprimerToutes(userId) {
    executer('DELETE FROM sessions WHERE user_id = ?', userId);
}

module.exports = {
    NOM_COOKIE,
    lireCookies,
    poserCookie,
    retirerCookie,
    creer,
    lireSession,
    lireJeton,
    supprimer,
    supprimerToutes,
    purger
};