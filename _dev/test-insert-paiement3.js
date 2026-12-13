const { db, executer, un, requete } = require('../serveur/db');

(async () => {
    try {
        const id = 'pay_test3_' + Date.now();
        
        // Test avec apply
        try {
            const stmt = db.prepare(
                `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
                 VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
            );
            stmt.run.apply(null, [id, 'tr_f374ae41f3b00d73', 5000, 'FCFA', 'orange', 'VYR-TEST3']);
            console.log('Test apply: OK');
        } catch (e) {
            console.log('Test apply: ERREUR -', e.message);
        }
        
        // Test avec run spread
        try {
            const stmt = db.prepare(
                `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, cree_le)
                 VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
            );
            stmt.run(...[id, 'tr_f374ae41f3b00d73', 5000, 'FCFA', 'orange', 'VYR-TEST4']);
            console.log('Test spread: OK');
        } catch (e) {
            console.log('Test spread: ERREUR -', e.message);
        }
        
        // Nettoyage
        executer(`DELETE FROM paiements WHERE id LIKE 'pay_test%'`);
        console.log('Nettoyage OK');
    } catch (e) {
        console.error('ERREUR:', e.message);
    }
})();
