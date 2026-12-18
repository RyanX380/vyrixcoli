/* ============================================================
   VyRixcoli — conversion entre la base et le front
   ------------------------------------------------------------
   La base parle en colonnes (client_id, colis en JSON…), le front
   parle en objets plats (clientId, colis en objet). Toute la
   traduction passe par ici : si la forme change un jour, c'est un
   seul fichier à corriger.

   Les noms de champs sont volontairement conservés à l'identique
   pour que les 22 pages n'aient rien à modifier.
   ============================================================ */

'use strict';

const { tout } = require('./db');

/* ---------- Dossiers ---------- */

function dossierDepuisLigne(r) {
    if (!r) return null;
    return {
        id: r.id,
        numero: r.numero,
        clientId: r.client_id,
        transitaireId: r.transitaire_id || null,
        colis: json(r.colis, {}),
        coordonnees: json(r.coordonnees, {}),
        documents: [],
        historique: json(r.historique, []),
        avis: r.avis ? json(r.avis, null) : null,
        statut: r.statut,
        demandeActiveId: r.demande_active_id || null,
        /* Fenêtre de livraison calculée à la création (estimation.js).
           null = dossier sans pays complets : pas d'estimation. */
        datePrevueDebut: r.date_prevue_debut || null,
        datePrevueFin: r.date_prevue_fin || null,
        /* Régime douanier : proposé selon l'intention du client,
           confirmé par le transitaire (regimeConfirmeLe non nul). */
        regime: r.regime || null,
        regimeConfirmeLe: r.regime_confirme_le || null,
        creeLe: r.cree_le,
        majLe: r.maj_le
    };
}

function dossierDepuisLigneAvecDocuments(r) {
    const d = dossierDepuisLigne(r);
    if (!d) return null;
    d.documents = tout(
        'SELECT * FROM documents WHERE dossier_id = ? ORDER BY cree_le',
        d.id
    ).map(documentDepuisLigne);
    return d;
}

/* ---------- Documents ---------- */

function documentDepuisLigne(r) {
    if (!r) return null;
    return {
        id: r.id,
        dossierId: r.dossier_id,
        nom: r.nom,
        type: r.type,
        taille: r.taille,
        chemin: r.chemin,
        creeLe: r.cree_le
    };
}

/* ---------- Demandes ---------- */

function demandeDepuisLigne(r) {
    if (!r) return null;
    return {
        id: r.id,
        dossierId: r.dossier_id,
        transitaireId: r.transitaire_id,
        statut: r.statut,
        motifRefus: r.motif_refus || '',
        creeLe: r.cree_le,
        repLe: r.rep_le || null
    };
}

/* ---------- Devis ---------- */

function devisDepuisLigne(r) {
    if (!r) return null;
    return {
        id: r.id,
        dossierId: r.dossier_id,
        transitaireId: r.transitaire_id,
        lignes: json(r.lignes, []),
        total: r.total,
        devise: r.devise,
        statut: r.statut,
        valideJusquAu: r.valide_jusqu_au || null,
        creeLe: r.cree_le,
        repLe: r.rep_le || null
    };
}

/* ---------- Utilitaires ---------- */

function json(texte, defaut) {
    if (texte === null || texte === undefined || texte === '') return defaut;
    if (typeof texte === 'object') return texte;
    try {
        const v = JSON.parse(texte);
        return v === null ? defaut : v;
    } catch (e) {
        return defaut;
    }
}

module.exports = {
    dossierDepuisLigne,
    dossierDepuisLigneAvecDocuments,
    documentDepuisLigne,
    demandeDepuisLigne,
    devisDepuisLigne,
    json
};