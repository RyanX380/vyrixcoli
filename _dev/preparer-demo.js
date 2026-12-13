'use strict';

/* Prépare la base et les fichiers pour la démo mise en ligne.
   ATTENTION : supprime TOUTES les données existantes de la base
   configurée (VYR_BDD ou serveur/donnees/vyrixcoli.db).

   Comptes créés :
     client       demo-client@vyr.local       / demo1234
     transitaire  demo-transitaire@vyr.local  / demo1234

   Exécuter : node _dev/preparer-demo.js
*/

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('../serveur/node_modules/bcryptjs');
const base = require('../serveur/db.js');

const racine = path.resolve(__dirname, '..');
const dossierFichiers = path.join(racine, 'serveur', 'donnees', 'fichiers');

/* ---------- RAZ ---------- */
for (const table of [
    'messages', 'conversations', 'notifications', 'dossiers_exclus',
    'demandes', 'documents', 'dossiers', 'favoris', 'avis', 'paiements',
    'abonnements', 'transitaires', 'sessions', 'utilisateurs'
]) {
    base.executer('DELETE FROM ' + table);
}
fs.rmSync(dossierFichiers, { recursive: true, force: true });
fs.mkdirSync(dossierFichiers, { recursive: true });
console.log('Base vidée, dossier des fichiers recréé.');

/* ---------- Aide ---------- */
const mdp = bcrypt.hashSync('demo1234', 10);
const id = préfixe => préfixe + '_' + crypto.randomBytes(6).toString('hex');
const date = (décalageJours = 0) =>
    new Date(Date.now() + décalageJours * 86400000).toISOString().slice(0, 19);

const clientId = id('cl');
const transitaireId = id('tr');
const dossierId = id('dos');
const demandeId = id('dem');
const conversationId = id('cnv');
const message1 = id('msg');
const message2 = id('msg');
const doc1 = id('doc');
const doc2 = id('doc');

/* ---------- Comptes ---------- */
base.executer(
    `INSERT INTO utilisateurs (id, role, nom, email, telephone, pays, mot_de_passe, actif, cree_le)
     VALUES (?, 'client', ?, ?, ?, ?, ?, 1, ?)`,
    clientId, 'Amara Diallo (démo)', 'demo-client@vyr.local',
    '+229 01 00 00 00 01', 'BJ', mdp, date(-30)
);
base.executer(
    `INSERT INTO utilisateurs (id, role, nom, email, telephone, pays, mot_de_passe, actif, cree_le)
     VALUES (?, 'transitaire', ?, ?, ?, ?, ?, 1, ?)`,
    transitaireId, 'Kossi Transit (démo)', 'demo-transitaire@vyr.local',
    '+229 01 00 00 00 02', 'BJ', mdp, date(-30)
);

base.executer(
    `INSERT INTO transitaires
       (user_id, societe, registre, pays_couverts, modes, types_colis, specialites,
        statut_verification, note_moyenne, nombre_avis, delai_reponse_heures)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'verifie', 5, 1, 24)`,
    transitaireId,
    'Kossi Transit SARL',
    'RCCM-BJ-DEMO-2026',
    JSON.stringify(['BJ', 'SN', 'CI', 'TG']),
    JSON.stringify(['maritime', 'aerien', 'routier']),
    JSON.stringify(['standard']),
    JSON.stringify(['e-commerce', 'vêtements'])
);

base.executer(
    `INSERT INTO abonnements (transitaire_id, statut, debut, fin)
     VALUES (?, 'actif', ?, ?)`,
    transitaireId, date(-10), date(20)
);
base.executer(
    `INSERT INTO paiements (id, transitaire_id, montant, devise, mode, reference, statut, cree_le)
     VALUES (?, ?, ?, 'FCFA', 'demonstration', 'DEMO-2026-001', 'reussi', ?)`,
    id('pai'), transitaireId, 5000, date(-10)
);

/* ---------- Dossier et pièces ---------- */
const dossierFichierClient = path.join(dossierFichiers, 'u' + clientId);
fs.mkdirSync(dossierFichierClient, { recursive: true });

const pdf = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 72>>stream
BT /F1 14 Tf 60 780 Td (Facture de demonstration - VyRixcoli) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>
%%EOF
`;
const pdfNom = 'facture-demo.pdf';
fs.writeFileSync(path.join(dossierFichierClient, pdfNom), pdf, 'utf8');
const txtNom = 'attestation-demo.txt';
fs.writeFileSync(
    path.join(dossierFichierClient, txtNom),
    'Attestation fictive pour la demonstration VyRixcoli.\nAucune valeur administrative.\n',
    'utf8'
);

const colis = {
    type: 'standard',
    description: 'T-shirts et accessoires',
    valeur: 85000,
    devise: 'FCFA',
    poids: 2.5,
    paysOrigine: 'CN',
    paysDestination: 'BJ',
    modeTransport: 'maritime',
    dateCommande: date(-12).slice(0, 10)
};
const coordonnees = {
    nom: 'Amara Diallo',
    telephone: '+229 01 00 00 00 01',
    adresse: 'Quartier Tokpa, Cotonou',
    ville: 'Cotonou',
    pays: 'BJ'
};
const historique = [
    { date: date(-12), texte: 'Dossier créé par le client.' },
    { date: date(-11), texte: 'Demande envoyée à Kossi Transit SARL.' },
    { date: date(-9), texte: 'Demande acceptée par le transitaire.' }
];

base.executer(
    `INSERT INTO dossiers
       (id, numero, client_id, transitaire_id, colis, coordonnees, historique,
        statut, demande_active_id, date_prevue_debut, date_prevue_fin, cree_le, maj_le)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'accepte', NULL, ?, ?, ?, ?)`,
    dossierId, 'VYX-2026-6001', clientId, transitaireId,
    JSON.stringify(colis), JSON.stringify(coordonnees), JSON.stringify(historique),
    date(-2), date(12), date(-12), date(-9)
);

base.executer(
    `INSERT INTO documents (id, dossier_id, nom, type, taille, chemin, cree_le)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    doc1, dossierId, 'Facture commerciale.pdf', 'facture',
    Buffer.byteLength(pdf), 'donnees/fichiers/u' + clientId + '/' + pdfNom, date(-11)
);
base.executer(
    `INSERT INTO documents (id, dossier_id, nom, type, taille, chemin, cree_le)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    doc2, dossierId, 'Attestation de demonstration.txt', 'attestation',
    82, 'donnees/fichiers/u' + clientId + '/' + txtNom, date(-11)
);

base.executer(
    `INSERT INTO demandes
       (id, dossier_id, transitaire_id, statut, motif_refus, cree_le, rep_le)
     VALUES (?, ?, ?, 'acceptee', '', ?, ?)`,
    demandeId, dossierId, transitaireId, date(-11), date(-9)
);

/* ---------- Messagerie ---------- */
base.executer(
    `INSERT INTO conversations (id, dossier_id, a_id, b_id, maj_le)
     VALUES (?, ?, ?, ?, ?)`,
    conversationId, dossierId, clientId, transitaireId, date(-1)
);
base.executer(
    `INSERT INTO messages (id, conversation_id, expediteur_id, texte, lu, cree_le)
     VALUES (?, ?, ?, ?, 1, ?)`,
    message1, conversationId, transitaireId,
    'Bonjour Amara, votre dossier VYX-2026-6001 est bien reçu. Nous nous occupons du dédouanement.', date(-9)
);
base.executer(
    `INSERT INTO messages (id, conversation_id, expediteur_id, texte, lu, cree_le)
     VALUES (?, ?, ?, ?, 0, ?)`,
    message2, conversationId, clientId,
    'Merci ! Pouvez-vous me confirmer la date de retrait à Cotonou ?', date(-1)
);

/* ---------- Divers ---------- */
base.executer(
    'INSERT INTO favoris (user_id, transitaire_id) VALUES (?, ?)',
    clientId, transitaireId
);
base.executer(
    `INSERT INTO avis (id, transitaire_id, client_id, note, texte, cree_le)
     VALUES (?, ?, ?, 5, 'Accompagnement clair et réactif (avis de démonstration).', ?)`,
    id('avis'), transitaireId, clientId, date(-3)
);
base.executer(
    `INSERT INTO notifications (id, user_id, type, texte, lien, lu, cree_le)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    id('not'), clientId, 'dossier',
    'Votre dossier VYX-2026-6001 a été accepté par Kossi Transit SARL.',
    'dossier.html?id=' + dossierId, date(-9)
);
base.executer(
    `INSERT INTO notifications (id, user_id, type, texte, lien, lu, cree_le)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    id('not'), transitaireId, 'message',
    'Nouveau message d’Amara Diallo sur le dossier VYX-2026-6001.',
    'messagerie.html', date(-1)
);

console.log('Jeu de démonstration créé :');
console.log('  client       demo-client@vyr.local      / demo1234');
console.log('  transitaire  demo-transitaire@vyr.local / demo1234');
console.log('  dossier      VYX-2026-6001 (accepté, 2 documents, 1 conversation)');
