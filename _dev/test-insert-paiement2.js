const { db, executer, un, requete } = require('../serveur/db');

(async () => {
    try {
        const id = 'pay_test2_' + Date.now();
        
        // Test 1: avec spread (comme dans mon code)
        try {
            executer(
                `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
                 VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
                [id, 'tr_f374ae41f3b00d73', 5000, 'FCFA', 'orange', 'VYR-TEST2']
            );
            console.log('Test 1 (spread): OK');
        } catch (e) {
            console.log('Test 1 (spread): ERREUR -', e.message);
        }
        
        // Test 2: sans spread, paramètres explicites
        try {
            const stmt = db.prepare(
                `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
                 VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
            );
            stmt.run(id, 'tr_f374ae41f3b00d73', 5000, 'FCFA', 'orange', 'VYR-TEST3');
            console.log('Test 2 (explicite): OK');
        } catch (e) {
            console.log('Test 2 (explicite): ERREUR -', e.message);
        }
        
        // Nettoyage
        executer(`DELETE FROM paiements WHERE id LIKE 'pay_test%'`);
        console.log('Nettoyage OK');
    } catch (e) {
        console.error('ERREUR:', e.message);
    }
})();
