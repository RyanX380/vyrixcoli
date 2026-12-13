/* ============================================================
   VyRixcoli — liste des conversations
   ------------------------------------------------------------
   La meme liste sert a deux endroits :
     - la route GET /api/messagerie
     - l'injection dans chaque page

   Elle est donc construite ici, une seule fois, pour que les deux ne
   puissent pas divergir. C'etait precisement le probleme : la page et
   la route ne tablaient pas pareil, et le nom du correspondant
   n'existait que dans la version injectee.
   ============================================================ */

'use strict';

const { tout, un } = require('./db');

function messageDepuisLigne(r) {
    if (!r) return null;
    return {
        id: r.id,
        dossierId: r.dossier_id,
        conversationId: r.conversation_id,
        /* Rang d'insertion : departage deux messages de la meme seconde. */
        seq: (r.seq_ligne === undefined ? r.rowid : r.seq_ligne) || 0,
        deId: r.expediteur_id,
        texte: r.texte || '',
        lu: !!r.lu,
        creeLe: r.cree_le
    };
}

/* Nom affiche d'un correspondant. Un transitaire se presente par sa
   societe, un client par son nom. */
function nomAffiche(userId) {
    if (!userId) return '—';
    const u = un('SELECT id, nom, role FROM utilisateurs WHERE id = ?', userId);
    if (!u) return '—';
    if (u.role === 'transitaire') {
        const t = un('SELECT societe FROM transitaires WHERE user_id = ?', userId);
        return (t && t.societe) || u.nom || '—';
    }
    return u.nom || '—';
}

/* Conversations d'un utilisateur : un dossier accepte donne une
   conversation, qu'elle ait deja des messages ou non. */
function listePour(u) {
    const dossiers = u.role === 'client'
        ? tout('SELECT * FROM dossiers WHERE client_id = ? ORDER BY cree_le DESC', u.id)
        : tout('SELECT * FROM dossiers WHERE transitaire_id = ? ORDER BY cree_le DESC', u.id);

    const conversations = [];
    for (const d of dossiers) {
        const msgs = tout(
            `SELECT m.*, m.rowid AS seq_ligne FROM messages m
             JOIN conversations c ON c.id = m.conversation_id
             WHERE c.dossier_id = ? ORDER BY m.cree_le ASC, m.rowid ASC`, d.id
        );
        const autreId = (u.role === 'client') ? d.transitaire_id : d.client_id;
        const dernier = msgs[msgs.length - 1] || null;
        const cnv = un(
            'SELECT id FROM conversations WHERE dossier_id = ? AND a_id = ? AND b_id = ?',
            d.id, d.client_id, d.transitaire_id
        );
        conversations.push({
            dossierId: d.id,
            numero: d.numero,
            conversationId: cnv ? cnv.id : null,
            autreId: autreId,
            autreRole: (u.role === 'client') ? 'transitaire' : 'client',
            /* Le nom vient du serveur : avant, il venait du stockage
               local du navigateur, et un transitaire qui ouvrait le site
               depuis un autre appareil voyait « — » a la place du nom du
               client avec qui il discute. */
            autreNom: nomAffiche(autreId),
            dernierMessage: messageDepuisLigne(dernier),
            nonLus: msgs.filter(m => !m.lu && m.expediteur_id !== u.id).length,
            total: msgs.length
        });
    }

    conversations.sort((a, b) => {
        const da = a.dernierMessage ? a.dernierMessage.creeLe : '';
        const db = b.dernierMessage ? b.dernierMessage.creeLe : '';
        if (da !== db) return db.localeCompare(da);
        /* Meme seconde : c'est le rang d'insertion qui tranche. */
        return (b.dernierMessage ? b.dernierMessage.seq : 0) -
               (a.dernierMessage ? a.dernierMessage.seq : 0);
    });
    return conversations;
}

module.exports = { listePour: listePour, nomAffiche: nomAffiche, messageDepuisLigne: messageDepuisLigne };