'use strict';

/* Point d'entrée pour un hébergement éphémère (Render, Railway…).
   Si la base est vide — premier démarrage ou disque remis à zéro — on
   installe le jeu de démonstration avant de lancer le serveur.
   Les données créées pendant la démo ne sont pas conservées entre
   deux redémarrages sans disque persistant : c'est attendu. */

const base = require('./db.js');

const compte = base.tout('SELECT COUNT(*) AS n FROM utilisateurs')[0];
if (!compte || compte.n === 0) {
    console.log('[démo] base vide : installation du jeu de démonstration…');
    /* Le script de seed supprime la base ; ici elle est vide, donc
       rien n'est perdu. */
    require('../_dev/preparer-demo.js');
} else {
    console.log('[démo] base existante : ' + compte.n + ' compte(s), aucun seed.');
}

require('./server.js');
