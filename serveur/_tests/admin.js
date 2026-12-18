/* ============================================================
   VyRixcoli — test de l'administration et du profil
   ------------------------------------------------------------
   Vérifie :
   - l'enregistrement des modifications de profil (PUT /api/moi) ;
   - le formulaire de contact (POST /api/contact) ;
   - l'accès réservé aux administrateurs ;
   - la vérification d'un transitaire, la lecture des messages
     et la réinitialisation d'un mot de passe.

   Lancement :  node serveur/_tests/admin.js
   ============================================================ */

'use strict';

const path = require('node:path');
const os = require('node:os');

process.env.VYR_BDD = path.join(os.tmpdir(), 'vyrixcoli-test-admin-' + Date.now() + '.db');
process.env.SECRET_SESSION = 'secret-de-test-0123456789abcdefghijklmnop';
process.env.NODE_ENV = 'test';
process.env.VYR_ADMIN_EMAIL = 'trans-admin@test.local';
process.env.SECRET_SAUVEGARDE = 'secret-de-sauvegarde-de-test';
process.env.VYR_SAUVEGARDES = path.join(os.tmpdir(), 'vyr-admin-sauv-' + Date.now());

const { un, executer } = require('../db');
const app = require('../server');

let reussis = 0, echecs = 0;
function verifier(intitule, condition, detail) {
    if (condition) { reussis++; console.log('  OK    ' + intitule); }
    else { echecs++; console.log('  ECHEC ' + intitule + (detail ? '  -> ' + detail : '')); }
}

function client(base) {
    let cookie = null;
    const faire = async (methode, chemin, corps) => {
        const r = await fetch(base + chemin, {
            method: methode,
            headers: Object.assign({ 'Content-Type': 'application/json' },
                                   cookie ? { Cookie: cookie } : {}),
            body: corps ? JSON.stringify(corps) : undefined
        });
        for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) {
            if (c.startsWith('vy_session=')) cookie = c.split(';')[0];
        }
        return { status: r.status, body: await r.json() };
    };
    return {
        get: (c) => faire('GET', c),
        post: (c, b) => faire('POST', c, b),
        put: (c, b) => faire('PUT', c, b),
        supprimer: (c) => faire('DELETE', c),
        cookie: () => cookie
    };
}

const serveur = app.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + serveur.address().port;

    console.log('\n=== 1. INSCRIPTIONS ===\n');

    const visiteur = client(base);
    const c = await visiteur.post('/api/inscription', {
        role: 'client', nom: 'Client Test', email: 'client-admin@test.local',
        motDePasse: 'motdepasse1'
    });
    verifier('compte client créé', c.status === 201, 'statut ' + c.status);

    const transitaire = client(base);
    const t = await transitaire.post('/api/inscription', {
        role: 'transitaire', nom: 'Transitaire Test', email: 'trans-admin@test.local',
        motDePasse: 'motdepasse1', societe: 'TSC Trans'
    });
    verifier('compte transitaire créé', t.status === 201, 'statut ' + t.status);
    const trId = t.body.utilisateur && t.body.utilisateur.id;

    /* Promotion en administrateur : la session relit la base à chaque
       requête, pas besoin de se reconnecter. */
    executer('UPDATE utilisateurs SET est_admin = 1 WHERE email = ?', 'client-admin@test.local');

    console.log('\n=== 2. PROFIL ===\n');

    const maj = await visiteur.put('/api/moi', {
        nom: 'Client Modifié', email: 'client-admin@test.local',
        telephone: '+229 01 00 00 00', pays: 'BJ',
        adresse: 'Rue 1', ville: 'Cotonou'
    });
    verifier('profil enregistré', maj.status === 200 && maj.body.utilisateur.nom === 'Client Modifié',
        JSON.stringify(maj.body));
    verifier('profil relu depuis la base',
        un('SELECT ville FROM utilisateurs WHERE email = ?', 'client-admin@test.local').ville === 'Cotonou');

    const conflit = await visiteur.put('/api/moi', { nom: 'X', email: 'trans-admin@test.local' });
    verifier('e-mail déjà pris refusé', conflit.status === 409, 'statut ' + conflit.status);

    const vide = await visiteur.put('/api/moi', { nom: '', email: 'client-admin@test.local' });
    verifier('nom vide refusé', vide.status === 400, 'statut ' + vide.status);

    console.log('\n=== 3. CONTACT ===\n');

    const contact = await visiteur.post('/api/contact', {
        nom: 'Awa', email: 'awa@exemple.com', sujet: 'Dossier',
        message: 'Bonjour, une question.'
    });
    verifier('message de contact enregistré', contact.status === 201, 'statut ' + contact.status);
    verifier('message lisible en base',
        !!un('SELECT id FROM messages_contact WHERE email = ?', 'awa@exemple.com'));

    const invalide = await visiteur.post('/api/contact', { email: 'pas-un-email', message: 'x' });
    verifier('contact invalide refusé', invalide.status === 400, 'statut ' + invalide.status);

    console.log('\n=== 4. ADMINISTRATION ===\n');

    const refuse = await transitaire.get('/api/admin/resume');
    verifier('non-admin : accès refusé (403)', refuse.status === 403, 'statut ' + refuse.status);

    const saisonRefusee = await transitaire.get('/api/admin/saison');
    verifier('saison : non-admin refusé', saisonRefusee.status === 403, 'statut ' + saisonRefusee.status);

    const saisonLue = await visiteur.get('/api/admin/saison');
    verifier('saison : lecture admin',
        saisonLue.status === 200 && saisonLue.body.choix === 'auto' &&
        Array.isArray(saisonLue.body.valeurs), JSON.stringify(saisonLue.body));

    const saisonEnreg = await visiteur.post('/api/admin/saison', { choix: 'noel' });
    verifier('saison : enregistrée',
        saisonEnreg.status === 200 &&
        un("SELECT valeur FROM reglages WHERE cle = 'saison'").valeur === 'noel',
        JSON.stringify(saisonEnreg.body));

    const saisonInvalide = await visiteur.post('/api/admin/saison', { choix: 'halloween' });
    verifier('saison : valeur inconnue refusée', saisonInvalide.status === 400, 'statut ' + saisonInvalide.status);

    const saisonRelue = await visiteur.get('/api/admin/saison');
    verifier('saison : relue', saisonRelue.body.choix === 'noel');

    const pageAccueil = await fetch(base + '/index.html');
    const htmlAccueil = await pageAccueil.text();
    verifier('la page reçoit le réglage de saison', /__VYR_SAISON__/.test(htmlAccueil) && /noel/.test(htmlAccueil));

    console.log('\n=== 4b. ANNONCES MARITIMES ===\n');

    const annonceNonAdmin = await transitaire.post('/api/admin/annonces', { societe: 'X', message: 'Y' });
    verifier('annonces : non-admin refusé', annonceNonAdmin.status === 403, 'statut ' + annonceNonAdmin.status);

    const annonceVide = await visiteur.post('/api/admin/annonces', { societe: '', message: '' });
    verifier('une annonce vide est refusée', annonceVide.status === 400, 'statut ' + annonceVide.status);

    const annonce = await visiteur.post('/api/admin/annonces', {
        societe: 'Maersk Bénin', port: 'BJ', type: 'arrivee', navire: 'MV Test',
        message: 'Arrivée prévue le 20 décembre.', dateAnnonce: '2026-12-20'
    });
    verifier('annonce publiée', annonce.status === 201 && !!(annonce.body.annonce || {}).id,
        JSON.stringify(annonce.body));

    const publiques = await fetch(base + '/api/annonces?port=BJ');
    const jp = await publiques.json();
    verifier('annonce visible publiquement', publiques.status === 200 &&
        (jp.annonces || []).some(a => a.societe === 'Maersk Bénin'));

    const listeAdmin = await visiteur.get('/api/admin/annonces');
    verifier('annonce listée dans l\'administration',
        listeAdmin.status === 200 && (listeAdmin.body.annonces || []).length >= 1);

    const suppr = await visiteur.supprimer('/api/admin/annonces/' + annonce.body.annonce.id);
    verifier('annonce supprimée', suppr.status === 200, 'statut ' + suppr.status);
    const apresSuppr = await (await fetch(base + '/api/annonces')).json();
    verifier('elle n\'apparaît plus', !(apresSuppr.annonces || []).some(a => a.id === annonce.body.annonce.id));

    console.log('\n=== 4c. SOCIÉTÉS MARITIMES ===\n');

    const maritimeVide = await visiteur.post('/api/admin/maritimes', { nom: '' });
    verifier('société sans nom refusée', maritimeVide.status === 400, 'statut ' + maritimeVide.status);

    const maritime = await visiteur.post('/api/admin/maritimes', {
        nom: 'Maersk Bénin', lignes: 'Cotonou - Lagos', escales: 'Cotonou, Lomé',
        contact: '+229 00 00 00 00'
    });
    verifier('société maritime ajoutée',
        maritime.status === 201 && !!maritime.body.societe.id, JSON.stringify(maritime.body));

    const maritimesPubliques = await (await fetch(base + '/api/maritimes')).json();
    verifier('société visible publiquement',
        (maritimesPubliques.societes || []).some(s => s.nom === 'Maersk Bénin'));

    const supprMaritime = await visiteur.supprimer('/api/admin/maritimes/' + maritime.body.societe.id);
    verifier('société maritime supprimée', supprMaritime.status === 200, 'statut ' + supprMaritime.status);

    console.log('\n=== 4d. ESCALES DES NAVIRES ===\n');

    const escaleInvalide = await visiteur.post('/api/admin/escales', {
        navire: 'MV Test', arrivee: '2026-12-20', depart: '2026-12-10'
    });
    verifier('escale : départ avant arrivée refusé', escaleInvalide.status === 400, 'statut ' + escaleInvalide.status);

    const escale = await visiteur.post('/api/admin/escales', {
        societe: 'Maersk Bénin', navire: 'MV Test', port: 'BJ',
        arrivee: '2026-12-20', depart: '2026-12-22', note: 'Retard possible'
    });
    verifier('escale ajoutée', escale.status === 201 && !!escale.body.escale.id,
        JSON.stringify(escale.body));

    const escalesPubliques = await (await fetch(base + '/api/escales')).json();
    verifier('escale visible publiquement',
        (escalesPubliques.escales || []).some(e => e.navire === 'MV Test'));

    const supprEscale = await visiteur.supprimer('/api/admin/escales/' + escale.body.escale.id);
    verifier('escale supprimée', supprEscale.status === 200, 'statut ' + supprEscale.status);

    console.log('\n=== 4e. ESPACE MARITIME ===\n');

    const compteMaritime = await visiteur.post('/api/admin/maritimes', {
        nom: 'Maritime Test', email: 'maritime@test.local', motDePasse: 'maritime1',
        lignes: 'Cotonou - Lagos'
    });
    verifier('compte maritime créé',
        compteMaritime.status === 201 && compteMaritime.body.societe.email === 'maritime@test.local',
        JSON.stringify(compteMaritime.body));

    const mauvaisMdp = await visiteur.post('/api/admin/maritimes', {
        nom: 'X', email: 'maritime2@test.local', motDePasse: 'court'
    });
    verifier('mot de passe faible refusé', mauvaisMdp.status === 400, 'statut ' + mauvaisMdp.status);

    const mar = client(base);
    const connexionMar = await mar.post('/api/connexion', {
        email: 'maritime@test.local', motDePasse: 'maritime1'
    });
    verifier('connexion maritime',
        connexionMar.status === 200 && connexionMar.body.utilisateur.estMaritime === true,
        JSON.stringify(connexionMar.body));

    const refusNonMaritime = await transitaire.post('/api/maritime/annonces', { message: 'X' });
    verifier('un compte non maritime est refusé',
        refusNonMaritime.status === 403, 'statut ' + refusNonMaritime.status);

    const moiMar = await mar.get('/api/maritime/moi');
    verifier('la société est reliée au compte',
        moiMar.status === 200 && moiMar.body.societe.nom === 'Maritime Test',
        JSON.stringify(moiMar.body));

    const annonceMar = await mar.post('/api/maritime/annonces', {
        type: 'arrivee', port: 'BJ', message: 'Navire en approche de Cotonou.'
    });
    verifier('annonce maritime publiée', annonceMar.status === 201, JSON.stringify(annonceMar.body));

    const publiquesMar = await (await fetch(base + '/api/annonces')).json();
    verifier('annonce maritime visible publiquement',
        (publiquesMar.annonces || []).some(a => a.societe === 'Maritime Test'));

    const supprAnnonceMar = await mar.supprimer('/api/maritime/annonces/' + annonceMar.body.annonce.id);
    verifier('annonce maritime supprimée', supprAnnonceMar.status === 200, 'statut ' + supprAnnonceMar.status);

    const escaleMar = await mar.post('/api/maritime/escales', {
        navire: 'MV Test', port: 'BJ', arrivee: '2026-12-20', depart: '2026-12-21'
    });
    verifier('escale maritime ajoutée', escaleMar.status === 201, JSON.stringify(escaleMar.body));

    console.log('\n=== 4f. FICHE, SUSPENSION, EXPORT ===\n');

    const fiche = await visiteur.get('/api/admin/comptes/' + trId);
    verifier('fiche accessible',
        fiche.status === 200 && fiche.body.utilisateur.id === trId, 'statut ' + fiche.status);
    verifier('fiche : listes fournies',
        Array.isArray(fiche.body.dossiersTransitaire) && Array.isArray(fiche.body.messages) &&
        Array.isArray(fiche.body.paiements));

    const ficheInconnue = await visiteur.get('/api/admin/comptes/inconnu');
    verifier('fiche : compte inconnu -> 404', ficheInconnue.status === 404, 'statut ' + ficheInconnue.status);

    const ficheRefusee = await transitaire.get('/api/admin/comptes/' + trId);
    verifier('fiche : non-admin refusé', ficheRefusee.status === 403, 'statut ' + ficheRefusee.status);

    const soiMeme = await visiteur.post('/api/admin/comptes/' + c.body.utilisateur.id + '/suspension',
        { suspendre: true });
    verifier('on ne suspend pas son propre compte', soiMeme.status === 400, 'statut ' + soiMeme.status);

    const suspension = await visiteur.post('/api/admin/comptes/' + trId + '/suspension', { suspendre: true });
    verifier('compte suspendu',
        suspension.status === 200 && un('SELECT actif FROM utilisateurs WHERE id = ?', trId).actif === 0,
        JSON.stringify(suspension.body));

    const moiSuspendu = await transitaire.get('/api/moi');
    verifier('la session du compte est fermée', moiSuspendu.status === 401, 'statut ' + moiSuspendu.status);

    const connexionSuspendue = await client(base).post('/api/connexion', {
        email: 'trans-admin@test.local', motDePasse: 'motdepasse1'
    });
    verifier('un compte suspendu ne se connecte plus', connexionSuspendue.status === 403,
        'statut ' + connexionSuspendue.status);

    const reactivation = await visiteur.post('/api/admin/comptes/' + trId + '/suspension', { suspendre: false });
    verifier('compte réactivé',
        reactivation.status === 200 && un('SELECT actif FROM utilisateurs WHERE id = ?', trId).actif === 1);

    const reconnexionApresReactivation = await client(base).post('/api/connexion', {
        email: 'trans-admin@test.local', motDePasse: 'motdepasse1'
    });
    verifier('il se reconnecte après réactivation', reconnexionApresReactivation.status === 200,
        'statut ' + reconnexionApresReactivation.status);

    const exportDonnees = await visiteur.get('/api/admin/comptes/' + trId + '/export');
    verifier('export accessible',
        exportDonnees.status === 200 && exportDonnees.body.utilisateur.id === trId);
    verifier('export : dossiers inclus', Array.isArray(exportDonnees.body.dossiers));
    verifier('export : aucun mot de passe', JSON.stringify(exportDonnees.body).indexOf('mot_de_passe') < 0);

    console.log('\n=== 4g. JOURNAL DES ACTIONS ===\n');

    const journal = await visiteur.get('/api/admin/journal');
    verifier('journal accessible',
        journal.status === 200 && Array.isArray(journal.body.entrees), 'statut ' + journal.status);

    const actions = (journal.body.entrees || []).map(e => e.action);
    verifier('changement de saison tracé', actions.includes('changement-saison'), actions.join(','));
    verifier('suspension tracée', actions.includes('suspension-compte'));
    verifier('réactivation tracée', actions.includes('reactivation-compte'));
    verifier('export tracé', actions.includes('export-donnees'));
    verifier('auteur renseigné', (journal.body.entrees || []).every(e => !!e.admin));

    const journalRefuse = await mar.get('/api/admin/journal');
    verifier('journal : non-admin refusé', journalRefuse.status === 403, 'statut ' + journalRefuse.status);

    console.log('\n=== 4h. SAUVEGARDE DU VOLUME ===\n');

    const sauvegardeCreee = await visiteur.post('/api/admin/sauvegarde', {});
    verifier('sauvegarde créée',
        sauvegardeCreee.status === 201 && !!(sauvegardeCreee.body.sauvegarde || {}).nom,
        JSON.stringify(sauvegardeCreee.body));

    const listeSauvegardes = await visiteur.get('/api/admin/sauvegardes');
    verifier('sauvegarde listée',
        listeSauvegardes.status === 200 && (listeSauvegardes.body.sauvegardes || []).length === 1);
    verifier('chiffrement configuré', listeSauvegardes.body.configure === true);

    const nomSauvegarde = sauvegardeCreee.body.sauvegarde.nom;
    const telechargementAnonyme = await client(base).get(
        '/api/admin/sauvegardes/' + encodeURIComponent(nomSauvegarde));
    verifier('téléchargement refusé sans session',
        telechargementAnonyme.status === 401, 'statut ' + telechargementAnonyme.status);

    /* Le fichier est binaire : fetch brut plutôt que le client JSON. */
    const telechargementAdmin = await fetch(
        base + '/api/admin/sauvegardes/' + encodeURIComponent(nomSauvegarde),
        { headers: { Cookie: visiteur.cookie() } });
    verifier('téléchargement admin', telechargementAdmin.status === 200,
        'statut ' + telechargementAdmin.status);
    const contenuTelecharge = Buffer.from(await telechargementAdmin.arrayBuffer());
    verifier('le fichier téléchargé est chiffré',
        contenuTelecharge.slice(0, 4).toString() === 'VYR1');

    const mauvaisNom = await visiteur.get(
        '/api/admin/sauvegardes/' + encodeURIComponent('../secret.db.enc'));
    verifier('nom de fichier invalide refusé', mauvaisNom.status === 400, 'statut ' + mauvaisNom.status);

    const anonyme = await client(base).get('/api/admin/resume');
    verifier('sans session : 401', anonyme.status === 401, 'statut ' + anonyme.status);

    const resume = await visiteur.get('/api/admin/resume');
    verifier('admin : résumé accessible', resume.status === 200 && resume.body.messagesNonLus >= 1,
        JSON.stringify(resume.body));

    const messages = await visiteur.get('/api/admin/messages');
    verifier('admin : messages listés',
        messages.status === 200 && messages.body.messages.length >= 1);
    const idMessage = messages.body.messages[0].id;
    const lu = await visiteur.post('/api/admin/messages/' + idMessage + '/lu', {});
    verifier('admin : message marqué lu', lu.status === 200 &&
        un('SELECT lu FROM messages_contact WHERE id = ?', idMessage).lu === 1);

    const verif = await visiteur.post('/api/admin/transitaires/' + trId + '/verification',
        { statut: 'verifie' });
    verifier('admin : transitaire vérifié', verif.status === 200 &&
        un('SELECT statut_verification FROM transitaires WHERE user_id = ?', trId)
            .statut_verification === 'verifie');
    verifier('le transitaire est notifié',
        !!un("SELECT id FROM notifications WHERE user_id = ? AND type = 'verification'", trId));

    const statutInconnu = await visiteur.post('/api/admin/transitaires/' + trId + '/verification',
        { statut: 'peut-etre' });
    verifier('statut inconnu refusé', statutInconnu.status === 400, 'statut ' + statutInconnu.status);

    const rech = await visiteur.get('/api/admin/utilisateurs?q=trans-admin');
    verifier('admin : recherche utilisateur',
        rech.status === 200 && rech.body.utilisateurs.length === 1);

    const reset = await visiteur.post('/api/admin/utilisateurs/' + trId + '/mot-de-passe', {});
    verifier('admin : mot de passe temporaire généré',
        reset.status === 200 && typeof reset.body.motDePasse === 'string' &&
        reset.body.motDePasse.length >= 8, JSON.stringify(reset.body));

    const reconnexion = await client(base).post('/api/connexion', {
        email: 'trans-admin@test.local', motDePasse: reset.body.motDePasse
    });
    verifier('le mot de passe temporaire fonctionne', reconnexion.status === 200,
        'statut ' + reconnexion.status);

    console.log('\n=== 5. ACCÈS GRATUIT ===\n');

    /* Nouvelle session : la réinitialisation du mot de passe a fermé
       celles du transitaire. */
    const session2 = client(base);
    await session2.post('/api/connexion', {
        email: 'trans-admin@test.local', motDePasse: reset.body.motDePasse
    });
    const statutAbo = await session2.get('/api/abonnement/statut');
    verifier('accès gratuit annoncé au transitaire',
        statutAbo.status === 200 && statutAbo.body.accesGratuit === true &&
        !!statutAbo.body.jusquAu, JSON.stringify(statutAbo.body));

    const moi = await session2.get('/api/moi');
    verifier('VYR_ADMIN_EMAIL donne le droit admin à la connexion',
        moi.status === 200 && moi.body.utilisateur.estAdmin === true,
        JSON.stringify(moi.body));

    console.log('\n=== 6. ACCÈS AUX PAGES ===\n');

    /* Sans session : seules l'accueil, la connexion et les pages
       légales sont servies ; le reste renvoie vers la connexion. */
    const accueilPage = await fetch(base + '/index.html', { redirect: 'manual' });
    verifier('accueil public', accueilPage.status === 200, 'statut ' + accueilPage.status);

    const connexionPage = await fetch(base + '/pages/connexion.html', { redirect: 'manual' });
    verifier('connexion publique', connexionPage.status === 200, 'statut ' + connexionPage.status);

    const guideAnonyme = await fetch(base + '/pages/guide.html', { redirect: 'manual' });
    verifier('plateforme refusée sans session', guideAnonyme.status === 302 &&
        /connexion\.html/.test(guideAnonyme.headers.get('location') || ''),
        'statut ' + guideAnonyme.status + ' -> ' + guideAnonyme.headers.get('location'));

    const guideConnecte = await fetch(base + '/pages/guide.html', {
        headers: { Cookie: session2.cookie() }, redirect: 'manual'
    });
    verifier('page accessible avec une session', guideConnecte.status === 200,
        'statut ' + guideConnecte.status);

    console.log('\n=== BILAN ===\n  ' + reussis + ' reussis, ' + echecs + ' echec(s)');
    serveur.close();
    process.exit(echecs ? 1 : 0);
});
