/* ============================================================
   VyRixcoli — compression des réponses
   ------------------------------------------------------------
   Sans compression, le serveur envoyait tout en clair : 433 Ko par
   page pour l'accueil, dont 81 Ko de CSS. Sur une connexion 3G
   faible — le cas courant au Sénégal ou au Bénin — c'est le premier
   poste de délai, bien avant le code lui-même.

   Après compression, les mêmes fichiers pèsent environ quatre fois
   moins. Le gain est réel et sans coût : zlib est inclus dans Node,
   aucune dépendance ajoutée.

   Trois prudences :

   - On ne comprime que ce qui se compresse. Du JPEG ou du WOFF2 sont
     déjà compressés : les recompresser coûterait du temps de
     processeur pour gagner presque rien.

   - On épargne les réponses sans corps (204, 304). Les 304 servent
     à la revalidation ETag, qui est justement ce qui allège les
     visites suivantes.

   - On rassemble la réponse avant de compresser, et on ne compresse
     pas chaque morceau séparément : cela produirait plusieurs flux
     gzip accolés au lieu d'un seul, que le navigateur ne sait pas
     relire. Le fichier CSS, envoyé en morceaux par express.static,
     etait justement casse de cette facon.
   ============================================================ */

'use strict';

const zlib = require('node:zlib');

/* Types où le ratio est bon. */
const COMPRESSIBLE = /^(text\/|application\/(javascript|json|xml|xhtml\+xml)|image\/(svg\+xml))/;

/* Formats déjà compressés : on les laisse tels quels. */
const DEJA_COMPRESSE = /\.(jpg|jpeg|png|gif|webp|avif|woff2?|ttf|eot|mp4|webm|zip|pdf|ico)$/i;

/* Réponses sans corps : la compression n'aurait rien à faire, et
   masquerait le 304. */
const SANS_CORPS = new Set([204, 205, 304]);

/* Au-dela, on renonce a compresser plutot que de grossir la memoire.
   Les fichiers du site sont tous bien en dessous : c'est une
   securite pour les envois de fichiers des utilisateurs. */
const PLAFOND = 4 * 1024 * 1024;

module.exports = function compression(req, res, next) {

    if (req.method === 'HEAD') return next();
    if (!/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) return next();
    if (DEJA_COMPRESSE.test(req.originalUrl.split('?')[0])) return next();

    const ecrire = res.write.bind(res);
    const finir = res.end.bind(res);

    let decide = false;
    let actif = false;
    const morceaux = [];
    let taille = 0;

    /* Une seule fois, a la premiere ecriture : le type MIME n'est
       souvent connu qu'a ce moment-la. */
    function preparer() {
        if (decide) return;
        decide = true;

        if (SANS_CORPS.has(res.statusCode)) return;
        if (!COMPRESSIBLE.test(String(res.getHeader('Content-Type') || ''))) return;

        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        /* La longueur annoncee ne decrit plus le contenu envoye. */
        res.removeHeader('Content-Length');
        actif = true;
    }

    function assembler(morceau, encodage) {
        const buf = Buffer.isBuffer(morceau) ? morceau : Buffer.from(String(morceau), encodage || 'utf8');
        morceaux.push(buf);
        taille += buf.length;
        return taille <= PLAFOND;
    }

    /* Trop gros : on coupe la compression et on laisse passer tel
       quel. L'en-tete pose jusqu'ici doit donc etre retire. */
    function abandonner() {
        if (!actif) return;
        actif = false;
        res.removeHeader('Content-Encoding');
        res.removeHeader('Vary');
        const tout = Buffer.concat(morceaux);
        morceaux.length = 0;
        ecrire(tout);
    }

    res.write = function (morceau, encodage, callback) {
        preparer();
        if (!actif) return ecrire(morceau, encodage, callback);

        if (!assembler(morceau, encodage)) abandonner();

        if (typeof callback === 'function') callback();
        return true;
    };

    res.end = function (morceau, encodage, callback) {
        /* Node accepte end([corps][, encodage][, callback]) : quand le
           premier argument est une fonction, c'est le callback. */
        if (typeof morceau === 'function') {
            callback = morceau;
            morceau = undefined;
        }

        preparer();

        if (actif && morceau !== undefined && morceau !== null) {
            if (!assembler(morceau, encodage)) abandonner();
        }

        /* Rien a compresser : on ferme directement. */
        if (!actif || morceaux.length === 0) {
            return finir(morceau === undefined ? null : morceau, encodage, callback);
        }

        const tout = Buffer.concat(morceaux);
        morceaux.length = 0;

        zlib.gzip(tout, (err, resultat) => {
            if (err) {
                /* Compression impossible : on renvoie le texte brut,
                   en retirant l'en-tete qui annoncerait du gzip. */
                res.removeHeader('Content-Encoding');
                ecrire(tout);
                return finir(null, encodage, callback);
            }
            ecrire(resultat);
            finir(null, encodage, callback);
        });
    };

    next();
};
