/* Test direct de l'insertion dans la table paiements */
const { db, executer, un } = require('../serveur/db');

(async () => {
    try {
        const id = 'pay_test_' + Date.now();
        const res = executer(
            `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
             VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
            [id, 'tr_f374ae41f3b00d73', 5000, 'FCFA', 'orange', 'VYR-TEST']
        );
        console.log('INSERT OK:', res);
        
        const p = un('SELECT * FROM paiements WHERE id = ?', id);
        console.log('Lecture:', p);
        
        executer(`DELETE FROM paiements WHERE id = ?`, id);
        console.log('Nettoyage OK');
    } catch (e) {
        console.error('ERREUR:', e.message);
        console.error('Stack:', e.stack);
    }
})();
