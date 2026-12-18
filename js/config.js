/* ============================================================
   VyRixcoli — config.js
   TOUTES les constantes modifiables du site (démonstration).
   Remplacez les valeurs marquées « À DÉFINIR » avant production.
   ============================================================ */

const CONFIG = {
    /* ---------- Identité ---------- */
    NOM_SITE: 'VyRixcoli',
    MODE_DEMO: true, // affiche le bandeau d'état en haut du site. À passer à false avant la mise en ligne :

    /* ============================================================
       GLOBE 3D (page Suivre un colis)
       Tous les réglages du globe sont ici.
       ============================================================ */
    GLOBE: {
        /* Rotation */
        VITESSE_ROTATION: 6,             // degrés par seconde
        DELAI_REPRISE_ROTATION: 3000,   // ms d'inactivité avant reprise
        ROTATION_PENDANT_SUIVI: false,  // true = le globe continue de tourner pendant l'affichage
        INCLINAISON: -18,                // inclinaison de l'axe (projection.rotate([lambda, phi, 0]))
        PHI_MAX: 60,                     // phi est bloqué à ±60° pour éviter tout retournement

        /* Projection */
        PRECISION: 0.3,                  // rééchantillonnage adaptatif de d3-geo
        GRATICULE: 30,                   // pas du graticule en degrés (0 = aucun)
                                       // 30° coûte ~1 ms de moins par image que 15°
                                       // et reste identique à 5 % d'opacité
        TAILLE_MAX: 560,                 // côté maximal du canvas, en pixels
        TAILLE_MIN: 240,
        MARGE_HALO: 1.16,                // le halo occupe ce facteur × rayon (minimum 1.12)

        /* Recentrage */
        DUREE_RECENTRAGE: 1500,          // ms
        ZOOM_RECENTRAGE: 1.35,           // facteur de zoom appliqué au recentrage

        /* Couleurs — le canvas est transparent, rien n'est peint derrière
           la sphère : ces couleurs ne servent qu'aux dégradés internes. */
        COULEUR_OCEAN_CENTRE: '#15304F',  // centre du disque océan
        COULEUR_OCEAN_BORD: '#050C1A',    // bord du disque océan
        COULEUR_OMBRE_BORD: '#02060E',    // voile sombre du pourtour (effet de volume)
        COULEUR_REFLET: '#9FE4FF',        // reflet spéculaire, en haut à gauche
        COULEUR_CONTINENT_CLAIR: '#4FC3FF',
        COULEUR_CONTINENT_FONCE: '#0E5A8A',
        COULEUR_LISERE: '#8FE0FF',
        COULEUR_ATMOSPHERE: '#00B4D8',
        COULEUR_GRILLE: '#5BC8F5',
        OPACITE_GRILLE: 0.055,
        OPACITE_LISERE: 0.55,            // liseré cyan des côtes
        EPAISSEUR_LISERE: 0.8,
        OPACITE_HALO_TERRES: 0.16,      // halo doux des terres (trait large, pas d'ombre portée)
        EPAISSEUR_HALO_TERRES: 3.5,
        OPACITE_ATMOSPHERE: 0.30,
        COULEUR_TRAJET: '#FF7A1A',
        COULEUR_ARRIVEE: '#DC2626',      // point rouge quand le colis est arrivé
        COULEUR_ORIGINE: '#BFEFFF',
        COULEUR_ETOILE: '#8FC7E8',
        OPACITE_ETOILE: 0.30,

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
        ARRIVEE_TEST_SECONDES: 0,  // ex. 15 pour tester en 15 secondes ; 0 = désactivé

        /* Mode debug (désactivé par défaut) : active la vérification
           automatique du rendu et la mesure de performance.
           Voir Globe._auditTour() dans globe.js. */
        MODE_DEBUG: false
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

    /* ---------- Pays du suivi (codes identiques au serveur) ----------
       Sert au globe de la page suivi quand on ne part pas d'une
       ville précise : le pays suffit à dessiner le trajet. */
    PAYS: {
        BJ: { nom: 'Bénin',         zone: 'uemoa',    lat: 6.37,  lon: 2.43 },
        BF: { nom: 'Burkina Faso',  zone: 'uemoa',    lat: 12.37, lon: -1.52 },
        CI: { nom: "Côte d'Ivoire", zone: 'uemoa',    lat: 5.36,  lon: -4.01 },
        GW: { nom: 'Guinée-Bissau', zone: 'uemoa',    lat: 11.86, lon: -15.60 },
        ML: { nom: 'Mali',          zone: 'uemoa',    lat: 12.64, lon: -8.00 },
        NE: { nom: 'Niger',         zone: 'uemoa',    lat: 13.51, lon: 2.11 },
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
    },

    /* Points de passage maritime par zone d'origine ([lat, lon]) :
       même route que le serveur/estimation.js, pour que le globe
       dessine exactement ce que le délai suppose. */
    PASSAGES_MARITIME: {
        asie:     [[1.26, 103.82], [-34.4, 18.5]],
        europe:   [[-5.6, -5.6], [-15.0, -25.0]],
        amerique: [[30.0, -40.0], [0.0, -20.0]]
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
    PRIX_ABONNEMENT_MENSUEL: 5000,   // valeur de démonstration, à définir

    /* ---------- Offres d'abonnement (PROVISOIRES) ----------
       Tarifs de démonstration en attendant mieux : le paiement réel
       n'est pas actif. PRIX_ABONNEMENT_MENSUEL reste le montant que le
       serveur facturera quand le paiement reviendra. */
    OFFRES_ABONNEMENT: [
        { id: 'decouverte', nom: 'Découverte', prix: 0, periode: '30 jours offerts',
          avantages: ['Essai gratuit de 30 jours', 'Recevoir des dossiers', 'Messagerie et notifications'] },
        { id: 'standard', nom: 'Standard', prix: 5000, periode: 'par mois',
          avantages: ['Tous les outils du transitaire', 'Devis en ligne', 'Pièces exigées et rappels'] },
        { id: 'pro', nom: 'Pro', prix: 15000, periode: 'par mois',
          avantages: ['Mise en avant dans les résultats', 'Plusieurs comptes pour la société', 'Export des dossiers'] },
        { id: 'entreprise', nom: 'Entreprise', prix: null, periode: 'sur devis',
          avantages: ['Offre adaptée au volume', 'Accompagnement dédié', 'Conditions négociées'] }
    ],
    DEVISE: 'FCFA',

    /* Un transitaire inscrit ne paie pas tout de suite : il dispose
       d'un délai pour souscrire. Passé ce délai sans paiement, son
       compte est suspendu : il conserve son espace et ses dossiers en
       cours, mais n'apparaît plus dans la liste proposée aux clients et
       ne reçoit plus de nouvelles demandes.

       Pendant le délai, il est traité comme un abonné : il est visible
       par les clients et peut recevoir des dossiers normalement. */
    DELAI_PAIEMENT_JOURS: 30,

    /* À partir de combien de jours avant l'échéance on commence à
       rappeler au transitaire que son délai se termine. */
    RAPPEL_AVANT_ECHEANCE_JOURS: 7,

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

    /* ---------- Taxes et redevances du simulateur ---------- */
    /* SOURCE : brochure officielle de la Direction Générale des Douanes
       du Bénin, page 27 (« Comment calculer les droits et taxes »).
       https://douanes.gouv.bj/storage/2020/10/brochure-douane2-mobile.pdf

       Ces taux remplacent des chiffres qui avaient été inventés pour la
       démonstration. Ils sont conformes à ce document — daté de 2020, à
       faire confirmer auprès de la Douane avant toute mise en ligne.

       Le DROIT DE DOUANE, lui, n'est pas dans cette liste : il dépend du
       code SH de la marchandise, dans le TEC. C'est pourquoi le
       simulateur demande le taux à l'utilisateur au lieu de l'inventer,
       comme il le faisait avant. */
    TAUX_SIMULATEUR: {
        /* Redevances et prélèvements, calculés sur la valeur en douane. */
        redevances: {
            rs: 0.010,   /* Redevance Statistique */
            rau: 0.005,  /* Redevance d'Aménagement Urbain */
            aib: 0.010   /* Acompte Assis sur le Bénéfice (1 % ; 3 % dans certains cas) */
        },

        /* Les prélèvements communautaires (PCS, PC, PUA, PC-AES) ne
           sont plus ici : ils dépendent de l'origine ET de la destination.
           Voir js/taxes.js. */

        /* Montant fixe, par déclaration. */
        redevanceInformatique: 10000,

        tvaParPays: { BJ: 0.18, BF: 0.18, CI: 0.18, GW: 0.15, ML: 0.18, NE: 0.19, SN: 0.18, TG: 0.18 },

        /* Transport et frais de dossier restent indicatifs : ils
           dépendent du transporteur choisi, pas de la douane. */
        fraisDossier: 2500,
        transportParKg: 1200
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
    },

    /* ============================================================
       CHEMINS DU SITE
       index.html est à la racine, toutes les autres pages sont dans
       pages/. Les fichiers .js génèrent des liens vers les pages et
       sont chargés depuis les deux emplacements : le chemin correct
       se calcule donc à l'exécution.
       ============================================================ */
    CHEMINS: {
        /* Préfixe pour atteindre une page depuis la page courante.
           '' quand on est déjà dans pages/ (lien entre sœurs),
           'pages/' depuis index.html à la racine. */
        prefixe: function () {
            return /\/pages\//.test(window.location.pathname) ? '' : 'pages/';
        },
        /* Un lien stocké en base (notification) est un nom de page
           relatif : on le préfixe au moment de l'afficher, pas au
           moment de l'enregistrer, sinon il serait figé pour la
           profondeur courante. Les URL externes, ancres et chemins
           déjà absolus sont laissés tels quels. */
        lien: function (v) {
            if (!v) return '#';
            if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(v)) return v;
            return CONFIG.CHEMINS.prefixe() + v;
        },
        /* Préfixe pour remonter à index.html : '' depuis la racine,
           '../' depuis pages/. */
        racine: function () {
            return /\/pages\//.test(window.location.pathname) ? '../' : '';
        }
    }
};

/* Raccourcis globaux utilisés par les autres scripts. */
window.VYR = {
    prefixe: function () { return CONFIG.CHEMINS.prefixe(); },
    racine: function () { return CONFIG.CHEMINS.racine(); },
    lien: function (v) { return CONFIG.CHEMINS.lien(v); },
    page: function (nom) { return CONFIG.CHEMINS.prefixe() + nom + ".html"; },
    accueil: function () { return CONFIG.CHEMINS.racine() + "index.html"; }
};
