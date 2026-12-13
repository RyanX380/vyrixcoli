/* ============================================================
   VyRixcoli — config.js
   TOUTES les constantes modifiables du site (démonstration).
   Remplacez les valeurs marquées « À DÉFINIR » avant production.
   ============================================================ */

const CONFIG = {
    /* ---------- Identité ---------- */
    NOM_SITE: 'VyRixcoli',
    MODE_DEMO: true, // toujours true tant qu'il n'y a pas de serveur

    /* ============================================================
       GLOBE 3D (page Suivre un colis)
       Tous les réglages du globe sont ici.
       ============================================================ */
    GLOBE: {
        /* Rotation */
        VITESSE_ROTATION: 6,             // degrés par seconde
        DELAI_REPRISE_ROTATION: 3000,   // ms d'inactivité avant reprise
        ROTATION_PENDANT_SUIVI: false,  // true = le globe continue de tourner pendant l'affichage

        /* Recentrage */
        DUREE_RECENTRAGE: 1500,          // ms
        ZOOM_RECENTRAGE: 1.35,           // facteur de zoom appliqué au recentrage

        /* Couleurs */
        COULEUR_FOND: '#050D1C',
        COULEUR_SPHERE_CENTRE: '#12294A',
        COULEUR_SPHERE_BORD: '#050B18',
        COULEUR_CONTINENT_CLAIR: '#3DB8F5',
        COULEUR_CONTINENT_FONCE: '#0E5A8A',
        COULEUR_LISERE: '#7FD9FF',
        COULEUR_ATMOSPHERE: '#00B4D8',
        COULEUR_GRILLE: '#5BC8F5',
        OPACITE_GRILLE: 0.06,
        /* Opacité de la face cachée des continents : évite l'apparition
           par morceaux quand une terre franchit l'horizon. */
        OPACITE_TERRES_FAR: 0.16,
        COULEUR_TRAJET: '#FF7A1A',
        COULEUR_ARRIVEE: '#DC2626',      // point rouge quand le colis est arrivé
        COULEUR_ORIGINE: '#BFEFFF',
        COULEUR_ETOILE: '#8FC7E8',

        /* Éléments */
        AFFICHER_POINT_ORIGINE: true,
        POSITION_ACTUELLE_SUR_LIGNE: false,  // prévu, désactivé par défaut
        AFFICHER_ETOILES: true,

        /* Animations (ms) */
        DUREE_TRACER: 1500,      // animation de dessin de la ligne
        DUREE_RETRACTION: 1400,  // rétraction de la ligne quand le colis arrive
        PERIODE_ONDES: 2000,     // période des ondes circulaires
        NOMBRE_ONDES: 3,

        /* Mode test (désactivé par défaut) : force l'arrivée après N secondes */
        ARRIVEE_TEST_SECONDES: 0   // ex. 15 pour tester en 15 secondes ; 0 = désactivé
    },

    /* ---------- Villes (lat, lon en degrés) ---------- */
    VILLES: {
        // Destinations UEMOA
        'Cotonou': { nom: 'Cotonou', pays: 'Bénin', lat: 6.37, lon: 2.43 },
        'Lome': { nom: 'Lomé', pays: 'Togo', lat: 6.13, lon: 1.22 },
        'Abidjan': { nom: 'Abidjan', pays: "Côte d'Ivoire", lat: 5.36, lon: -4.01 },
        'Dakar': { nom: 'Dakar', pays: 'Sénégal', lat: 14.72, lon: -17.47 },
        'Ouagadougou': { nom: 'Ouagadougou', pays: 'Burkina Faso', lat: 12.37, lon: -1.52 },
        'Bamako': { nom: 'Bamako', pays: 'Mali', lat: 12.64, lon: -8.00 },
        'Niamey': { nom: 'Niamey', pays: 'Niger', lat: 13.51, lon: 2.11 },
        'Bissau': { nom: 'Bissau', pays: 'Guinée-Bissau', lat: 11.86, lon: -15.60 },
        // Origines
        'Guangzhou': { nom: 'Guangzhou', pays: 'Chine', lat: 23.13, lon: 113.26 },
        'Shenzhen': { nom: 'Shenzhen', pays: 'Chine', lat: 22.54, lon: 114.06 },
        'Shanghai': { nom: 'Shanghai', pays: 'Chine', lat: 31.23, lon: 121.47 },
        'Dubai': { nom: 'Dubaï', pays: 'Émirats arabes unis', lat: 25.20, lon: 55.27 },
        'Istanbul': { nom: 'Istanbul', pays: 'Turquie', lat: 41.01, lon: 28.98 },
        'Paris': { nom: 'Paris', pays: 'France', lat: 48.86, lon: 2.35 },
        'Anvers': { nom: 'Anvers', pays: 'Belgique', lat: 51.22, lon: 4.40 },
        'NewYork': { nom: 'New York', pays: 'États-Unis', lat: 40.71, lon: -74.01 }
    },

    /* ---------- Points de passage (pour que le trajet maritime reste en mer) ---------- */
    ETAPES_MARITIMES: {
        'Cotonou': [[1.26, 103.82], [-34.4, 18.5]],          // Singapour, Cap de Bonne-Espérance
        'Lome': [[1.26, 103.82], [-34.4, 18.5]],
        'Abidjan': [[1.26, 103.82], [-34.4, 18.5]],
        'Dakar': [[1.26, 103.82], [-34.4, 18.5]],
        'Bissau': [[1.26, 103.82], [-34.4, 18.5]]
    },

    /* ---------- Colis de démonstration (données fictives) ---------- */
    COLIS_DEMO: [
        {
            numero: 'VXK-2026-001',
            origine: 'Guangzhou', destination: 'Cotonou',
            mode: 'maritime', statut: 'transit',
            delaiJours: 3, delaiHeures: 14,
            description: 'Textile et accessoires'
        },
        {
            numero: 'VXK-2026-002',
            origine: 'Paris', destination: 'Abidjan',
            mode: 'aerien', statut: 'douane',
            delaiJours: 0, delaiHeures: 6,
            description: 'Électronique'
        },
        {
            numero: 'VXK-2026-003',
            origine: 'Dubai', destination: 'Dakar',
            mode: 'aerien', statut: 'livre',
            delaiJours: 0, delaiHeures: 0,
            description: 'Cosmétiques'
        }
    ],

    /* ---------- Abonnement transitaire (À DÉFINIR) ---------- */
    PRIX_ABONNEMENT_MENSUEL: 5000,   // valeur de démonstration, À DÉFINIR
    DEVISE: 'FCFA',

    /* ---------- Délai de réponse transitaire (heures) ---------- */
    DELAI_REPONSE_HEURES: 48,

    /* ---------- Délai de réponse pour la demande de dossier (minutes) ---------- */
    /* En production : géré par un traitement planifié côté serveur (cron / job). */
    /* En démonstration : vérification par setInterval + au chargement de chaque page. */
    DELAI_REPONSE_MINUTES: 120,
    /* Mode test : à activer manuellement pour tester l'expiration en 1 minute. Désactivé par défaut. */
    DELAI_REPONSE_MINUTES_TEST: 1,

    /* ---------- Documents : formats et taille max ---------- */
    DOC_FORMATS_AUTORISES: ['pdf', 'jpg', 'jpeg', 'png'],
    DOC_TAILLE_MAX_MO: 5,

    /* ---------- Les 8 pays de l'UEMOA ---------- */
    PAYS_UEMOA: [
        { code: 'BJ', nom: 'Bénin' },
        { code: 'BF', nom: 'Burkina Faso' },
        { code: 'CI', nom: "Côte d'Ivoire" },
        { code: 'GW', nom: 'Guinée-Bissau' },
        { code: 'ML', nom: 'Mali' },
        { code: 'NE', nom: 'Niger' },
        { code: 'SN', nom: 'Sénégal' },
        { code: 'TG', nom: 'Togo' }
    ],

    /* ---------- Modes de transport ---------- */
    MODES_TRANSPORT: [
        { id: 'maritime', libelle: 'Maritime (bateau)' },
        { id: 'aerien', libelle: 'Aérien (avion)' },
        { id: 'routier', libelle: 'Routier (camion)' }
    ],

    /* ---------- Types de colis et documents requis ---------- */
    /* Listes indicatives, À CONFIRMER avec le transitaire et la douane */
    TYPES_COLIS: [
        {
            id: 'standard',
            libelle: 'Colis standard (vêtements, accessoires)',
            documentsRequis: [
                { nom: 'Facture ou preuve d\'achat', aide: 'Facture du vendeur ou capture de la commande.' },
                { nom: 'Pièce d\'identité du destinataire', aide: 'CNI, passeport ou permis en cours de validité.' },
                { nom: 'Numéro de suivi ou lettre de transport', aide: 'Tracking du transporteur ou LTA/B/L.' }
            ],
            documentsOptionnels: [
                { nom: 'Photos du colis', aide: 'Photos du contenu emballé.' }
            ]
        },
        {
            id: 'electronique',
            libelle: 'Électronique et téléphones',
            documentsRequis: [
                { nom: 'Facture ou preuve d\'achat', aide: 'Facture du vendeur.' },
                { nom: 'Pièce d\'identité du destinataire', aide: 'CNI ou passeport.' },
                { nom: 'Numéro de suivi ou lettre de transport', aide: 'Tracking du transporteur.' },
                { nom: 'Facture détaillée avec numéros de série', aide: 'Chaque appareil avec son numéro de série IMEI.' }
            ],
            documentsOptionnels: [
                { nom: 'Fiche technique', aide: 'Spécifications du produit si la douane l\'exige.' }
            ]
        },
        {
            id: 'alimentaire',
            libelle: 'Alimentaire et cosmétiques',
            documentsRequis: [
                { nom: 'Facture ou preuve d\'achat', aide: 'Facture du vendeur.' },
                { nom: 'Pièce d\'identité du destinataire', aide: 'CNI ou passeport.' },
                { nom: 'Numéro de suivi ou lettre de transport', aide: 'Tracking du transporteur.' },
                { nom: 'Certificat sanitaire ou conformité', aide: 'Selon le produit, certificat d\'origine/conformité.' }
            ],
            documentsOptionnels: []
        },
        {
            id: 'sante',
            libelle: 'Médicaments et produits de santé',
            documentsRequis: [
                { nom: 'Facture ou preuve d\'achat', aide: 'Facture de la pharmacie.' },
                { nom: 'Pièce d\'identité du destinataire', aide: 'CNI ou passeport.' },
                { nom: 'Numéro de suivi ou lettre de transport', aide: 'Tracking du transporteur.' },
                { nom: 'Ordonnance ou autorisation d\'importation', aide: 'Ordonnance ou autorisation sanitaire.' }
            ],
            documentsOptionnels: []
        },
        {
            id: 'auto',
            libelle: 'Pièces auto et machines',
            documentsRequis: [
                { nom: 'Facture ou preuve d\'achat', aide: 'Facture du vendeur.' },
                { nom: 'Pièce d\'identité du destinataire', aide: 'CNI ou passeport.' },
                { nom: 'Numéro de suivi ou lettre de transport', aide: 'Tracking du transporteur.' },
                { nom: 'Facture détaillée avec références', aide: 'Références précises de chaque pièce.' }
            ],
            documentsOptionnels: [
                { nom: 'Certificat d\'origine', aide: 'Si la douane l\'exige.' }
            ]
        },
        {
            id: 'marchandises',
            libelle: 'Marchandises commerciales',
            documentsRequis: [
                { nom: 'Facture commerciale', aide: 'Facture commerciale officielle.' },
                { nom: 'Packing list (liste de colisage)', aide: 'Détail du contenu et des colis.' },
                { nom: 'Registre de commerce ou identifiant fiscal', aide: 'RCCM ou numéro fiscal de l\'importateur.' },
                { nom: 'Certificat d\'origine', aide: 'Document d\'origine des marchandises.' }
            ],
            documentsOptionnels: []
        }
    ],

    /* ---------- Taux d'exemple pour le simulateur (estimatifs, non contractuels) ---------- */
    /* Inspirés de data/baremes.json — À remplacer par les barèmes officiels */
    TAUX_SIMULATEUR: {
        categories: [
            { id: 'essentiels', libelle: 'Biens essentiels', droit: 0.00 },
            { id: 'necessite', libelle: 'Première nécessité', droit: 0.05 },
            { id: 'intrants', libelle: 'Intrants', droit: 0.05 },
            { id: 'finis', libelle: 'Produits finis', droit: 0.20 },
            { id: 'consommation', libelle: 'Consommation finale', droit: 0.35 }
        ],
        tvaParPays: { BJ: 0.18, BF: 0.18, CI: 0.18, GW: 0.15, ML: 0.18, NE: 0.19, SN: 0.18, TG: 0.18 },
        fraisDossier: 2500,       // FCFA, estimatif
        transportParKg: 1200,     // FCFA/kg, estimatif
        fourchetteVariation: 0.15 // ±15 % pour la fourchette min/max
    },

    /* ---------- Statuts d'un dossier ---------- */
    STATUTS_DOSSIER: [
        { id: 'brouillon', libelle: 'Brouillon' },
        { id: 'envoye', libelle: 'Envoyé' },
        { id: 'recu', libelle: 'Reçu par le transitaire' },
        { id: 'verification', libelle: 'En vérification' },
        { id: 'correction', libelle: 'Correction demandée' },
        { id: 'accepte', libelle: 'Accepté' },
        { id: 'dedouanement', libelle: 'En dédouanement' },
        { id: 'dedouane', libelle: 'Dédouané' },
        { id: 'livraison', libelle: 'En livraison' },
        { id: 'livre', libelle: 'Livré' },
        { id: 'refuse', libelle: 'Refusé' },
        { id: 'annule', libelle: 'Annulé' }
    ],

    /* ---------- Statut d'un dossier → classe badge ---------- */
    STATUT_CLASSE: {
        brouillon: 'brouillon', envoye: 'transit', recu: 'transit', verification: 'transit',
        correction: 'port', accepte: 'transit', dedouanement: 'port', dedouane: 'transit',
        livraison: 'transit', livre: 'livre', refuse: 'probleme', annule: 'probleme'
    },

    /* ---------- Clés localStorage (démonstration) ---------- */
    LS_PREFIXE: 'vyrixcoli_',

    /* ---------- Comptes de démonstration (signalés, sans mot de passe réel) ---------- */
    /* En démo, l'authentification est simulée : aucun mot de passe n'est stocké. */
    COMPTES_DEMO: {
        client: {
            id: 'demo-client',
            role: 'client',
            nom: 'Client Démo',
            email: 'client.demo@vyrixcoli.local',
            telephone: '+221 77 000 0000',
            pays: 'SN',
            creeLe: '2026-01-01'
        },
        transitaires: [
            {
                id: 'demo-trans-1',
                role: 'transitaire',
                nom: 'Aïssatou Diallo',
                email: 'contact@transafrica.sn',
                telephone: '+221 33 000 0000',
                pays: 'SN',
                creeLe: '2025-06-01',
                societe: 'Trans-Africa SARL',
                registre: 'RCCM SN-2020-B12-345',
                paysCouverts: ['SN', 'CI', 'BJ', 'TG'],
                modes: ['maritime', 'aerien', 'routier'],
                typesColis: ['standard', 'electronique', 'marchandises'],
                specialites: ['Textile', 'Électronique', 'E-commerce'],
                statutVerification: 'verifie',
                abonnement: { statut: 'actif', debut: '2026-10-01', fin: '2026-11-01' },
                noteMoyenne: 4.8,
                nombreAvis: 42,
                delaiReponseHeures: 12
            },
            {
                id: 'demo-trans-2',
                role: 'transitaire',
                nom: 'Kouadio Mensah',
                email: 'info@goglogistics.ci',
                telephone: '+225 20 000 0000',
                pays: 'CI',
                creeLe: '2025-08-15',
                societe: 'Gulf of Guinea Logistics',
                registre: 'RCCM CI-2019-A07-112',
                paysCouverts: ['CI', 'SN', 'BF', 'ML'],
                modes: ['maritime', 'routier'],
                typesColis: ['standard', 'alimentaire', 'auto'],
                specialites: ['Agroalimentaire', 'Pièces auto'],
                statutVerification: 'verifie',
                abonnement: { statut: 'expire', debut: '2026-08-01', fin: '2026-09-01' },
                noteMoyenne: 4.2,
                nombreAvis: 27,
                delaiReponseHeures: 24
            },
            {
                id: 'demo-trans-3',
                role: 'transitaire',
                nom: 'Ibrahim Touré',
                email: 'sahel@transport.ml',
                telephone: '+223 20 000 0000',
                pays: 'ML',
                creeLe: '2026-09-20',
                societe: 'Sahel Transport',
                registre: 'RCCM ML-2026-C03-890',
                paysCouverts: ['ML', 'BF', 'NE'],
                modes: ['routier'],
                typesColis: ['standard'],
                specialites: ['Textile'],
                statutVerification: 'en_attente',
                abonnement: { statut: 'aucun', debut: null, fin: null },
                noteMoyenne: 0,
                nombreAvis: 0,
                delaiReponseHeures: 48
            }
        ]
    }
};
