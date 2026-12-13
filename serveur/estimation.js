/* ============================================================
   VyRixcoli — estimation des délais de livraison
   ------------------------------------------------------------
   Une seule formule, calculée ICI, côté serveur : le chrono
   affiché au navigateur ne peut être choisi ni négocié par
   celui-ci.

       jours = tampon de départ + distance ÷ vitesse + douane + livraison

   Deux choix qui font la fiabilité :

   1. La distance suit la VRAIE route. Le maritime passe par
      Singapour puis le Cap de Bonne-Espérance (comme les ETAPES
      du globe), pas en ligne droite : Guangzhou → Cotonou « à vol
      d'oiseau » fait 12 000 km, la réalité maritime en fait ~19 500.
      Un calcul au grand cercle se tromperait de plus de 15 jours.

   2. On renvoie une FENÊTRE (joursMin…joursMax), jamais un jour
      exact. Une estimation honnête vaut mieux qu'une fausse
      précision : « entre le 12 et le 19 janvier » se vérifie,
      « le 15 janvier » se dément.

   L'utilisateur ne saisit AUCUN numéro : date de commande, pays
   d'expédition et pays de destination suffisent.
   ============================================================ */

'use strict';

const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;

/* Pays connus : code → ville de référence (pour la distance), zone
   et, le cas échéant, absence de littoral.
   zone : uemoa | europe | asie | amerique | autre                */
const PAYS = {
    BJ: { nom: 'Bénin',         zone: 'uemoa',    lat: 6.37,  lon: 2.43 },
    BF: { nom: 'Burkina Faso',  zone: 'uemoa',    lat: 12.37, lon: -1.52, enclave: true },
    CI: { nom: "Côte d'Ivoire", zone: 'uemoa',    lat: 5.36,  lon: -4.01 },
    GW: { nom: 'Guinée-Bissau', zone: 'uemoa',    lat: 11.86, lon: -15.60 },
    ML: { nom: 'Mali',          zone: 'uemoa',    lat: 12.64, lon: -8.00, enclave: true },
    NE: { nom: 'Niger',         zone: 'uemoa',    lat: 13.51, lon: 2.11,  enclave: true },
    SN: { nom: 'Sénégal',       zone: 'uemoa',    lat: 14.72, lon: -17.47 },
    TG: { nom: 'Togo',          zone: 'uemoa',    lat: 6.13,  lon: 1.22 },
    FR: { nom: 'France',        zone: 'europe',   lat: 48.86, lon: 2.35 },
    DE: { nom: 'Allemagne',     zone: 'europe',   lat: 53.55, lon: 9.99 },
    GB: { nom: 'Royaume-Uni',   zone: 'europe',   lat: 51.51, lon: -0.13 },
    TR: { nom: 'Turquie',       zone: 'europe',   lat: 41.01, lon: 28.98 },
    CN: { nom: 'Chine',         zone: 'asie',     lat: 23.13, lon: 113.26 },
    IN: { nom: 'Inde',          zone: 'asie',     lat: 19.08, lon: 72.88 },
    US: { nom: 'États-Unis',    zone: 'amerique', lat: 40.71, lon: -74.01 },
    autre: { nom: 'Autre pays', zone: 'autre',    lat: null,  lon: null }
};

const UEMOA = ['BJ', 'BF', 'CI', 'GW', 'ML', 'NE', 'SN', 'TG'];

/* Vitesse effective porte-à-porte (km/jour). */
const VITESSE = { aerien: 1200, routier: 600, maritime: 700 };

/* Points de passage maritime par zone d'origine ([lat, lon]),
   repris de la logique ETAPES_MARITIMES du globe. */
const PASSAGES = {
    asie:     [[1.26, 103.82], [-34.4, 18.5]],   // Singapour, Cap de Bonne-Espérance
    europe:   [[-5.6, -5.6], [-15.0, -25.0]],    // Gibraltar, Cap-Vert
    amerique: [[30.0, -40.0], [0.0, -20.0]],     // Atlantique Nord, Atlantique tropical
    uemoa:    [],
    autre:    []
};

/* Distance de repli quand l'origine est « autre » : la moyenne
   d'un long-courrier, plutôt qu'une distance inventée. */
const DISTANCE_INCONNUE = 9000;

/* Tampons fixes (jours). */
const TAMPONS = {
    aerien:   { depart: 1, douane: 2, livraison: 1 },
    routier:  { depart: 1, douane: 2, livraison: 1 },
    maritime: { depart: 3, douane: 2, livraison: 1 }
};
const TRANSIT_ENCLAVE = 3;   // destination sans littoral : route finale
const MARGE_MIN = 2;         // demi-largeur de fenêtre, minimum
const MARGE_RATIO = 0.15;    // … ou 15 % de la durée de base

/* ------------------------------------------------------------
   Dates
   ------------------------------------------------------------ */

function isoDate(d) {
    const t = (d instanceof Date) ? d : new Date(d);
    if (isNaN(t.getTime())) return null;
    return t.toISOString().slice(0, 10);
}

function ajouterJours(dateStr, jours) {
    const t = Date.parse(String(dateStr) + 'T00:00:00Z');
    if (isNaN(t)) return null;
    return new Date(t + jours * 86400000).toISOString().slice(0, 10);
}

/* Format AAAA-MM-JJ, valide (pas de 31 février), pas dans le futur,
   pas plus vieux que 2 ans — une commande ne peut pas dater d'il y a
   dix ans, et encore moins de la semaine prochaine. */
function dateValide(s) {
    if (!RE_DATE.test(String(s || ''))) return false;
    const t = Date.parse(s + 'T00:00:00Z');
    if (isNaN(t)) return false;
    /* V8 « décale » les dates impossibles (31 février → 3 mars) :
       on exige que la date relue soit identique à la saisie. */
    if (new Date(t).toISOString().slice(0, 10) !== s) return false;
    const aujourd = Date.parse(isoDate(new Date()) + 'T00:00:00Z');
    if (t > aujourd) return false;
    if (aujourd - t > 730 * 86400000) return false;
    return true;
}

/* Fin de journée (UTC) : « livré le 15 » signifie « vivant le 15 ». */
function cibleJour(dateStr) {
    return Date.parse(String(dateStr) + 'T23:59:59Z');
}

/* Jours restants avant la fin prévue (négatif = retard). */
function joursRestants(dateFin, maintenant) {
    const cible = cibleJour(dateFin);
    if (isNaN(cible)) return 0;
    const m = (maintenant instanceof Date ? maintenant : new Date(maintenant || Date.now())).getTime();
    return Math.ceil((cible - m) / 86400000);
}

/* Jours de retard (0 si livré ou pas encore de fin prévue). */
function retardJours(dateFin, statut, maintenant) {
    if (!dateFin || statut === 'livre') return 0;
    const cible = cibleJour(dateFin);
    if (isNaN(cible)) return 0;
    const m = (maintenant instanceof Date ? maintenant : new Date(maintenant || Date.now())).getTime();
    return m > cible ? Math.ceil((m - cible) / 86400000) : 0;
}

/* ------------------------------------------------------------
   Distance
   ------------------------------------------------------------ */

function enRadian(deg) { return deg * Math.PI / 180; }

function distanceDirecte(a, b) {
    const dLat = enRadian(b.lat - a.lat);
    const dLon = enRadian(b.lon - a.lon);
    const h = Math.pow(Math.sin(dLat / 2), 2) +
        Math.cos(enRadian(a.lat)) * Math.cos(enRadian(b.lat)) *
        Math.pow(Math.sin(dLon / 2), 2);
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* Distance du trajet : directe en air/route, en suivant les points
   de passage en mer. Pays d'origine inconnu → distance de repli. */
function distanceTrajet(origine, destination, mode) {
    const o = PAYS[String(origine || '').toUpperCase()];
    const d = PAYS[String(destination || '').toUpperCase()];
    if (!o || !d || o.lat === null || d.lat === null) return DISTANCE_INCONNUE;
    if (mode !== 'maritime') return distanceDirecte(o, d);

    const points = [o]
        .concat((PASSAGES[o.zone] || []).map(p => ({ lat: p[0], lon: p[1] })))
        .concat([d]);
    let total = 0;
    for (let i = 0; i < points.length - 1; i++) {
        total += distanceDirecte(points[i], points[i + 1]);
    }
    return total;
}

/* ------------------------------------------------------------
   Déduction du mode (page publique : l'utilisateur ne choisit
   pas le transport, on le devine du trajet et on l'AFFICHE)
   ------------------------------------------------------------ */

function deduireMode(origine, destination) {
    const o = PAYS[String(origine || '').toUpperCase()];
    const d = PAYS[String(destination || '').toUpperCase()];
    if (!o || !d) return 'maritime';
    if (origine === destination) return 'routier';            // même pays
    if (o.zone === 'uemoa' && d.zone === 'uemoa') return 'routier';  // corridor UEMOA
    if (o.zone === 'europe') return 'aerien';                 // express depuis l'Europe
    return 'maritime';                                        // long-courrier e-commerce
}

/* ------------------------------------------------------------
   Estimation complète
   ------------------------------------------------------------ */

/**
 * @param {{dateCommande?:string, origine:string, destination:string, mode?:string}} o
 * @returns {object} estimation, ou { erreur } si la demande est invalide
 */
function estimer(o) {
    const origine = String((o || {}).origine || '').toUpperCase();
    const destination = String((o || {}).destination || '').toUpperCase();
    if (!PAYS[origine]) return { erreur: 'Pays d’expédition inconnu.' };
    if (!PAYS[destination]) return { erreur: 'Pays de destination inconnu.' };

    let dateCommande = o.dateCommande ? String(o.dateCommande) : isoDate(new Date());
    if (!dateValide(dateCommande)) {
        return { erreur: 'Date de commande invalide (format AAAA-MM-JJ, pas dans le futur, moins de 2 ans).' };
    }

    const modeDemande = (o.mode && VITESSE[o.mode]) ? o.mode : null;
    const mode = modeDemande || deduireMode(origine, destination);

    const distance = distanceTrajet(origine, destination, mode);
    const tampon = TAMPONS[mode];
    const transit = Math.max(1, Math.ceil(distance / VITESSE[mode]));
    const cible = PAYS[destination];

    const base = tampon.depart + transit + tampon.douane + tampon.livraison +
        (cible.enclave ? TRANSIT_ENCLAVE : 0);
    const marge = Math.max(MARGE_MIN, Math.ceil(base * MARGE_RATIO));
    const joursMin = Math.max(1, base - marge);
    const joursMax = base + marge;

    return {
        origine: origine,
        destination: destination,
        origineNom: PAYS[origine].nom,
        destinationNom: PAYS[destination].nom,
        mode: mode,
        modeDeduit: !modeDemande,
        distanceKm: Math.round(distance),
        joursMin: joursMin,
        joursMax: joursMax,
        dateCommande: dateCommande,
        dateDebut: ajouterJours(dateCommande, joursMin),
        dateFin: ajouterJours(dateCommande, joursMax)
    };
}

/* ------------------------------------------------------------
   Réajustement à chaque changement de statut
   ------------------------------------------------------------
   Livré → la fin devient la date réelle.
   Dédouanement / livraison → la fin peut être RESSERRÉE si le
   dossier avance plus vite que prévu, mais jamais ALLONGÉE :
   reculer la date après coup, ce serait masquer un retard.
   ------------------------------------------------------------ */

function reajusterFin(dateFin, statut, maintenant) {
    if (!dateFin) return null;
    const jour = isoDate(maintenant || new Date());
    if (!jour) return dateFin;
    if (statut === 'livre') return jour;

    let plafond = null;
    if (statut === 'dedouanement') plafond = ajouterJours(jour, 4);
    if (statut === 'livraison') plafond = ajouterJours(jour, 3);
    if (plafond && plafond < dateFin) return plafond;
    return dateFin;
}

module.exports = {
    PAYS, UEMOA, VITESSE, PASSAGES,
    estimer, deduireMode, distanceTrajet,
    dateValide, ajouterJours, isoDate,
    joursRestants, retardJours, reajusterFin
};
