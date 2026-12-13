'use strict';

/* Point d'entrée pour un hébergement éphémère (Railway, Render…).
   Si la base est vide — premier démarrage ou disque remis à zéro — on
   installe le jeu de démonstration avant de lancer le serveur.

   On lance expressément l'écoute ici : server.js ne le fait que quand
   il est le module principal, or ici il est chargé par demarrer.js.
   Sans cet appel, le processus n'a rien à faire et s'arrête. */

const base = require('./db.js');
const config = require('./config.js');
const sessions = require('./sessions.js');
const app = require('./server.js');

const compte = base.tout('SELECT COUNT(*) AS n FROM utilisateurs')[0];
if (!compte || compte.n === 0) {
    console.log('[démo] base vide : installation du jeu de démonstration…');
    /* Le script de seed supprime la base ; ici elle est vide, donc
       rien n'est perdu. */
    require('../_dev/preparer-demo.js');
} else {
    console.log('[démo] base existante : ' + compte.n + ' compte(s), aucun seed.');
}

const serveur = app.listen(config.port, config.hote, () => {
    sessions.purger();
    console.log('');
    console.log('  VyRixcoli (démo)');
    console.log('  http://' + config.hote + ':' + config.port);
    console.log('');
});

process.on('SIGINT', () => {
    console.log('\n  arrêt du serveur');
    serveur.close(() => process.exit(0));
});
