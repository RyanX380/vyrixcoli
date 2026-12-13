const { db, executer, un } = require('../serveur/db');

(async () => {
    try {
        const id = 'pay_test4_' + Date.now();
        
        // Test avec apply(stmt, params)
        try {
            const stmt = db.prepare(
                `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
                 VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
            );
            stmt.run.apply(stmt, [id, 'tr_f374ae41f3b00d73', 5000, 'FCFA', 'orange', 'VYR-TEST4']);
            console.log('Test apply(stmt, params): OK');
        } catch (e) {
            console.log('Test apply(stmt, params): ERREUR -', e.message);
        }
        
        // Test avec spread direct sur tableau
        try {
            const params = [id, 'tr_f374ae41f3b00d73', 5000, 'FCFA', 'orange', 'VYR-TEST5'];
            const stmt = db.prepare(
                `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
                 VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
            );
            stmt.run(...params);
            console.log('Test spread tableau: OK');
        } catch (e) {
            console.log('Test spread tableau: ERREUR -', e.message);
        }
        
        // Nettoyage
        executer(`DELETE FROM paiements WHERE id LIKE 'pay_test%'`);
        console.log('Nettoyage OK');
    } catch (e) {
        console.error('ERREUR:', e.message);
    }
})();
