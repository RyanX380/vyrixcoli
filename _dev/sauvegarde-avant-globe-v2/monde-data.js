/* ============================================================
   VyRixcoli — monde-data.js
   Données des terres émergées pour le dessin du globe.

   FORMAT : chaque continent est un tableau de "anneaux" (polygones
   fermés). Un anneau est un tableau plat de couples [lat, lon]
   en degrés : [lat0, lon0, lat1, lon1, ...].

   CONTRAINTE IMPORTANTE
   ---------------------
   Un anneau doit être un polygone SIMPLE. Si un anneau repasse par un
   sommet déjà visité (ce qui arrive quand on concatène plusieurs
   contours qui se touchent), le moteur globe.js le découpe
   automatiquement en sous-anneaux au niveau de ce sommet — sinon la
   règle de remplissage « nonzero » de Canvas annule les boucles de
   sens opposé et crée des trous.

   VARIABLE GLOBALE : window.MONDE_TERRES

   SOURCE ET REMPLACEMENT
   ----------------------
   VERSION ACTUELLE : contours simplifiés construits à la main,
   volontairement grossiers mais reconnaissables (les 7 continents,
   le Groenland, Madagascar, le Japon, les Grandes et Petites Antilles,
   l'Islande, la Nouvelle-Zélande, la Borneo).

   POUR LA VERSION OFFICIELLE :
   Natural Earth « land » en résolution 110m (domaine public) —
   https://www.naturalearthdata.com/downloads/110m-physical-vectors/
   Pour remplacer ce fichier :
     1. Télécharger ne_110m_land.geojson
     2. Pour chaque géométrie Polygon / MultiPolygon, ne garder que
        les anneaux extérieurs
     3. Aplatir chaque anneau en [lat, lon, lat, lon, ...] et
        l'ajouter au tableau
     4. Conserver le nom de la variable : window.MONDE_TERRES
   Aucun autre fichier n'a besoin d'être modifié.
   ============================================================ */

window.MONDE_TERRES = [

    /* ---------------- AMÉRIQUE DU NORD ---------------- */
    [
        /* contour principal (Alaska → Canada → Mexique → Panama) */
        71, -156, 68, -140, 70, -125, 60, -139, 60, -124, 49, -125, 46, -123,
        42, -124, 37, -122, 34, -118, 32, -117, 30, -112, 26, -108, 23, -106,
        19, -104, 16, -99, 15, -94, 13, -88, 11, -84, 9, -79, 8, -77, 11, -74,
        18, -88, 21, -87, 19, -90, 21, -97, 26, -97, 30, -89, 31, -81, 34, -76,
        40, -74, 45, -66, 47, -60, 52, -56, 58, -62, 62, -78, 66, -85, 69, -95,
        71, -110, 73, -125, 71, -156
    ],
    /* Groenland */
    [83, -30, 80, -20, 76, -18, 70, -22, 66, -34, 62, -42, 60, -48, 65, -53,
     70, -55, 76, -58, 82, -45, 83, -30],

    /* ---------------- AMÉRIQUE DU SUD ---------------- */
    [
        12, -72, 11, -64, 6, -60, 4, -52, 0, -50, -5, -35, -9, -35, -13, -38,
        -18, -39, -23, -41, -27, -48, -33, -53, -38, -57, -45, -68, -52, -69,
        -55, -70, -50, -75, -44, -73, -35, -71, -25, -70, -18, -70, -12, -77,
        -6, -81, 0, -80, 4, -77, 8, -77, 12, -72
    ],

    /* ---------------- AFRIQUE ---------------- */
    [
        37, -6, 33, 0, 32, 10, 31, 20, 31, 32, 22, 37, 12, 44, 11, 51, 2, 46,
        -5, 42, -11, 40, -18, 40, -26, 34, -34, 25, -34, 18, -30, 17, -23, 14,
        -16, 12, -6, 9, 4, 9, 4, 0, 8, -14, 13, -17, 21, -17, 27, -13, 33, -8,
        37, -6
    ],
    /* Madagascar */
    [-12, 49, -16, 50, -20, 47, -25, 45, -25, 47, -20, 49, -16, 49, -12, 49],

    /* ---------------- EURASIE (Europe + Asie) ---------------- */
    [
        /* Europe occidentale / scandinave */
        71, 25, 70, 40, 66, 40, 60, 30, 60, 25, 65, 21, 69, 23, 71, 25,
        /* Atlantique nord / Ibérie */
        58, 5, 62, 5, 65, 10, 71, 25,
        /* Russie (nord) */
        76, 60, 73, 100, 71, 130, 70, 160, 66, 180, 60, 170, 60, 140, 66, 130,
        73, 100,
        /* Sibérie orientale /.packages */
        66, 180, 62, 170, 60, 163, 58, 155, 54, 141, 48, 135, 43, 131, 39, 127,
        35, 129, 38, 126, 40, 124, 39, 118, 35, 121, 31, 121, 25, 120, 21, 114,
        22, 108, 21, 106, 18, 106, 16, 108, 11, 109, 9, 105, 10, 100, 13, 100,
        20, 98, 22, 94, 21, 88, 22, 80, 15, 74, 8, 77, 8, 80, 13, 87, 21, 89,
        22, 94,
        /* Asie du sud / Arabie */
        26, 70, 22, 67, 20, 62, 17, 55, 12, 45, 13, 43, 17, 39, 22, 37, 28, 34,
        31, 32, 36, 36, 36, 30, 40, 26, 41, 29,
        /* Turquie / Caucase / Europe de l'Est */
        41, 29, 45, 30, 46, 34, 45, 40, 48, 40, 52, 40, 55, 37, 58, 37, 61, 35,
        66, 33, 69, 33, 66, 25, 70, 21, 65, 21, 60, 25,
        /* retour vers l'Europe du Nord */
        71, 25
    ],
    /* Îles */
    [36, 23, 40, 26, 41, 29, 37, 26, 35, 23], /* Crète */
    [37, 14, 38, 16, 37, 15, 36, 14],         /* Sicile */
    [40, 14, 41, 16, 40, 15, 39, 14],         /* Italie du Sud */

    /* ---------------- AMÉRIQUE CENTRALE / ANTILLES ---------------- */
    [15, -93, 16, -89, 15, -86, 13, -84, 11, -84, 12, -88, 14, -92],
    [19, -73, 20, -71, 19, -70, 18, -72, 18, -74], /* Haïti */
    [19, -72, 18, -70, 17, -71, 18, -74, 19, -73], /* Cuba (est) */

    /* ---------------- OCÉANIE ---------------- */
    [
        -11, 131, -12, 136, -14, 140, -17, 146, -20, 149, -25, 153, -31, 153,
        -37, 150, -38, 145, -35, 140, -32, 133, -26, 122, -20, 118, -16, 122,
        -12, 129, -11, 131
    ],
    /* Nouvelle-Zélande */
    [-34, 173, -37, 178, -41, 175, -40, 171, -44, 168, -46, 167, -44, 172,
     -40, 175, -37, 175, -34, 173],

    /* ---------------- DIVERSES ÎLES ---------------- */
    [65, -22, 66, -18, 64, -16, 63, -20, 64, -23, 65, -22], /* Islande */
    [54, -10, 55, -6, 52, -6, 51, -10, 52, -12, 54, -10], /* Irlande */
    [4, 118, 7, 118, 7, 119, 4, 119, 4, 118],             /* Bornéo (est) */
    [-4, 137, -2, 141, -4, 146, -9, 147, -9, 140, -7, 137, -4, 137], /* Nouvelle-Guinée */
    [45, 141, 45, 144, 43, 145, 41, 141, 34, 140, 33, 137, 34, 135, 36, 136,
     38, 139, 41, 140, 45, 141], /* Japon */
    /* Antarctique : un calotte. On décrit le pôle puis on fait le tour
       du parallèle -78 sur 360° ; le dernier point (lon 360) referme
       le parallèle sur le premier (lon 0). Une bande (-70) comme
       auparavant produisait un saut de 360° de longitude que
       l'interpolation ne pouvait pas suivre. */
    [-90, 0, -78, 0, -78, 45, -78, 90, -78, 135, -78, 180,
        -78, 225, -78, 270, -78, 315, -78, 360]
];