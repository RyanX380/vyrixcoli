/* ============================================================
   VyRixcoli — globe.js
   Moteur du globe terrestre, rendu Canvas 2D via d3-geo.

   POURQUOI d3-geo
   ---------------
   Une projection orthographique « maison » ne suffit pas : il faut
   additionally couper les polygones à l'horizon (calculer l'intersection
   du contour avec le cercle limite puis reconstruire la frontière le
   long de cet arc), gérer l'antiméridien et rééchantillonner les arêtes
   longues. C'est exactement ce que fait d3-geo avec clipAngle(90) +
   precision(). Tout bugs d'horizon deviennent structurellement
   impossibles.

   Le build UMD officiel est utilisé tel quel, chargé par <script> —
   aucune importation ES, aucun appel réseau : le site fonctionne
   toujours en double-clic sur index.html (protocole file://).

   ORDRE DE CHARGEMENT OBLIGATOIRE (voir suivi.html) :
       _dev/libs/d3-array.min.js  -> crée le global d3
       _dev/libs/d3-geo.min.js    -> s'y attache (d3-array est une dépendance)
       _dev/libs/topojson-client.min.js
   d3-array doit précéder d3-geo, sinon geoPath utilise une classe
   Adder inexistante et l'écran reste noir.

   ORDRE DE DESSIN À CHAQUE IMAGE
   1. clearRect          (canvas transparent, rien derrière la sphère)
   2. étoiles
   3. halo atmosphérique
   4. disque océan
   5. graticule          (découpé sur la sphère)
   6. terres             (remplissage dégradé + halo large + liseré)
   7. lumière            (ombre du pourtour + reflet haut-gauche)
   8. contour de la sphère (fin et doux)
   9. trajet, origine, destination, ondes
   ============================================================ */

window.Globe = (function () {
    'use strict';

    const D2R = Math.PI / 180;

    /* ============================================================
       ÉTAT
       ============================================================ */
    let canvas = null;
    let ctx = null;
    let projection = null;   // d3.geoOrthographic
    let chemin = null;       // d3.geoPath(projection, ctx)

    let W = 0, H = 0, DPR = 1;
    let R = 0;               // rayon de base de la sphère, en pixels
    let cx = 0, cy = 0;

    /* Rotation au sens d3 : rotate([lambda, phi, 0]).
       lambda est le point de vue ; augmenter lambda fait défiler les
       terres vers la gauche, soit une rotation propre autour de l'axe. */
    let lambda = 0;
    let phi = -18;
    let velLambda = 0, velPhi = 0;   // inertie du glissement

    let zoom = 1;
    let zoomCible = 1;

    let pointeurActif = false;
    let dernierX = 0, dernierY = 0;
    let derniereInteraction = 0;
    let enPause = false;
    let colisAffiche = false;

    let segments = [];       // [{ lat, lon }] — grand cercle complet
    let geoTrajet = null;    // { type:'LineString', coordinates:[[lon,lat],…] }
    let trace = 0;
    let traceActif = false;
    let retraction = -1;
    /* true quand le tracé est piloté par le chrono d'un dossier :
       on affiche alors le trajet complet en fond et une tête de
       progression, plutôt qu'une ligne qui s'arrête dans le vide. */
    let progression = false;

    let origine = null;
    let destination = null;
    let arrivee = false;
    let tempsAnim = 0;

    let terreGeo = null;     // GeoJSON des terres (chargé à la demande)
    let graticule = null;
    let donneesOK = false;

    let reducedMotion = false;
    let enCours = false;
    let lastFrame = 0;
    let animCentrage = null;
    let observateur = null;
    let io = null;
    let hauteurForcee = null;
    let modeLeger = false;

    /* Étoiles : tirées une seule fois, positions déterministes
       (aucun Math.random par image, donc aucun scintillement). */
    const ETOILES = (function () {
        const list = [];
        for (let i = 0; i < 40; i++) {
            const a = (i * 137.508) % 360;
            list.push({
                x: (Math.sin(a * D2R) * 0.5 + 0.5),
                y: ((i * 61) % 97) / 97,
                s: 0.5 + ((i * 17) % 10) / 10 * 0.7
            });
        }
        return list;
    })();

    function cfg() { return CONFIG.GLOBE; }
    function pasGraticule() {
        const g = cfg().GRATICULE;
        if (g === 0) return 0;              // 0 = pas de graticule du tout
        return modeLeger ? Math.max(30, g || 30) : (g || 30);
    }
    function maintenant() {
        return (typeof performance !== 'undefined' && performance.now)
            ? performance.now() : Date.now();
    }
    function d3() { return window.d3; }

    /* ============================================================
       DONNÉES DES TERRES
       ============================================================ */
    /* monde-data.js fournit du TopoJSON (world-atlas / Natural Earth).
       S'il fournit déjà du GeoJSON, on l'utilise tel quel : le
       remplacement de la source ne demande qu'une seule chose. */
    function chargerTerres() {
        if (terreGeo) return terreGeo;
        const src = window.MONDE_TERRES_TOPO || window.MONDE_TERRES;
        if (!src) return null;

        if (src.type === 'FeatureCollection' || src.type === 'GeometryCollection' ||
            src.type === 'MultiPolygon' || src.type === 'Polygon') {
            terreGeo = src;                      // déjà du GeoJSON
            donneesOK = true;
            return terreGeo;
        }
        if (src.type === 'Topology' && window.topojson && src.objects && src.objects.land) {
            terreGeo = window.topojson.feature(src, src.objects.land);
            window.MONDE_TERRES = terreGeo;      // mémorisé, évite de reconvertir
            donneesOK = true;
            return terreGeo;
        }
        return null;
    }

    /* ============================================================
       INITIALISATION
       ============================================================ */
    function init(cv, options) {
        options = options || {};
        canvas = cv;
        if (!canvas || !canvas.getContext) return false;

        const d = d3();
        if (!d || !d.geoOrthographic || !d.geoPath) {
            console.error('VyRixcoli : d3-geo absent. Vérifiez que _dev/libs/d3-array.min.js est chargé AVANT _dev/libs/d3-geo.min.js dans site/suivi.html.');
            return false;
        }
        try { ctx = canvas.getContext('2d'); } catch (e) { return false; }
        if (!ctx) return false;

        projection = d.geoOrthographic()
            .clipAngle(90)                 // découpe exacte à l'horizon
            .precision(cfg().PRECISION || 0.3);
        chemin = d.geoPath(projection, ctx);

        reducedMotion = !!(window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        if (typeof options.lat === 'number') phi = -options.lat;
        if (typeof options.lon === 'number') lambda = -options.lon;

        // Données et graticule prêts AVANT le premier dessin : sinon le
        // Path2D du graticule serait construit avec un objet vide.
        if (!chargerTerres()) {
            console.error('VyRixcoli : données des terres introuvables dans monde-data.js');
        }
        graticule = pasGraticule() ? d.geoGraticule(pasGraticule())() : null;

        redimensionner();
        brancherObservateurs();
        brancherEvenements();

        lastFrame = 0;
        boucle(maintenant());
        return true;
    }

    function brancherObservateurs() {
        const parent = canvas.parentElement || canvas;
        if (typeof ResizeObserver !== 'undefined') {
            observateur = new ResizeObserver(function () { redimensionner(); });
            observateur.observe(parent);
        } else {
            window.addEventListener('resize', redimensionner);
        }

        // Pause quand le globe sort de l'écran
        if (typeof IntersectionObserver !== 'undefined') {
            io = new IntersectionObserver(function (entrees) {
                if (!entrees[0].isIntersecting) enPause = true;
                else if (!document.hidden) reprendre();
            }, { threshold: 0.01 });
            io.observe(canvas);
        }
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) enPause = true;
            else if (aLecran()) reprendre();
        });
    }

    function aLecran() {
        if (!canvas) return false;
        const r = canvas.getBoundingClientRect();
        return r.bottom > 0 && r.top < (window.innerHeight || 0);
    }

    /* ============================================================
       TAILLE — canvas CARRÉ, sphère dimensionnée pour que le halo
       tienne toujours, même au zoom maximal de recentrage.
       ============================================================ */
    function redimensionner() {
        if (!canvas || !ctx) return;
        const g = cfg();
        const parent = canvas.parentElement || canvas;
        const rect = parent.getBoundingClientRect();

        const petit = window.innerWidth <= 768;
        if (modeLeger !== petit) {
            modeLeger = petit;
            graticule = pasGraticule() ? d3().geoGraticule(pasGraticule())() : null;
        }
        DPR = Math.min(window.devicePixelRatio || 1, petit ? 1.5 : 2);

        const dispo = rect.width || g.TAILLE_MIN;
        let cote = Math.max(g.TAILLE_MIN, Math.min(dispo, g.TAILLE_MAX));
        if (hauteurForcee) cote = Math.min(cote, hauteurForcee);
        cote = Math.round(cote);

        W = cote; H = cote;
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

        cx = W / 2; cy = H / 2;

        // Le halo occupe MARGE_HALO × rayon. On réserve cette place
        // dès la taille de base, en tenant compte du zoom maximal :
        // sinon l'atmosphère serait tronquée pendant le recentrage.
        const zoomMax = Math.max(1, g.ZOOM_RECENTRAGE || 1);
        const marge = Math.max(1.12, g.MARGE_HALO || 1.16);
        R = (W / 2) / (zoomMax * marge);

        // redessiner() applique lui-même la projection puis reconstruit
        // les chemins en cache : inutile de le faire deux fois ici.
        redessiner();
    }

    function appliquerProjection() {
        if (!projection) return;
        projection
            .rotate([lambda, phi, 0])
            .translate([cx, cy])
            .scale(R * zoom);
        reconstruireChemins();
    }

    /* Les chemins des terres et du graticule ne changent que lorsque la
       projection change. On les construit UNE fois dans un Path2D, au
       lieu de regénérer le tracé des terres trois fois par image (halo,
       remplissage, liseré) : c'était le poste de coût principal.
       d3.geoPath accepte n'importe quel objet respectant l'API Canvas —
       un Path2D en fait partie. */
    let cheminMemoTerres = null;   // d3.geoPath lié à un Path2D
    let cheminMemoGraticule = null;
    let cheminTrajet = null;
    let pTerres = null;            // Path2D des terres
    let pGraticule = null;         // Path2D du graticule
    let aPath2D = (typeof Path2D !== 'undefined');

    function reconstruireChemins() {
        if (!aPath2D || !projection) return;
        try {
            const geo = chargerTerres();

            pTerres = new Path2D();
            if (!cheminMemoTerres) cheminMemoTerres = d3().geoPath(projection, pTerres);
            else cheminMemoTerres.context(pTerres);
            if (geo) cheminMemoTerres(geo);

            pGraticule = new Path2D();
            if (!cheminMemoGraticule) cheminMemoGraticule = d3().geoPath(projection, pGraticule);
            else cheminMemoGraticule.context(pGraticule);
            if (graticule) cheminMemoGraticule(graticule);
        } catch (e) {
            aPath2D = false;       // repli silencieux sur le tracé direct
            pTerres = pGraticule = null;
            cheminMemoTerres = cheminMemoGraticule = null;
        }
    }

    function setHauteur(h) { hauteurForcee = h; redimensionner(); }

    /* ============================================================
       MATHÉMATIQUES DU TRAJET — grands cercles via d3.geoInterpolate
       ============================================================ */
    function construireGeoTrajet(orig, dest, etapes) {
        const d = d3();
        const pts = [[orig.lon, orig.lat]];
        let precedent = orig;

        const intermediaires = (etapes && etapes.length) ? etapes : [];
        for (let k = 0; k < intermediaires.length; k++) {
            pts.push.apply(pts, sampleSegment(d, precedent, intermediaires[k]));
            precedent = intermediaires[k];
        }
        pts.push.apply(pts, sampleSegment(d, precedent, dest));
        return pts;
    }

    /* On échantillonne chaque portion en fonction de l'angle réel :
       un trajet maritime de 12 000 km demande plus de points qu'un vol
       de 5 000 km, et une étape voisine moins qu'une étape éloignée. */
    function sampleSegment(d, a, b) {
        const distDeg = d.geoDistance([a.lon, a.lat], [b.lon, b.lat]) / D2R;
        const n = Math.max(6, Math.min(180, Math.ceil(distDeg / 1.2)));
        const interp = d.geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
        const out = [];
        for (let i = 1; i <= n; i++) out.push(interp(i / n));
        return out;
    }

    /* ============================================================
       API PUBLIQUE (inchangée)
       ============================================================ */
    function afficherTrajet(o) {
        if (!o || !o.origine || !o.destination) return;
        const coords = construireGeoTrajet(o.origine, o.destination, o.etapes || null);
        geoTrajet = { type: 'LineString', coordinates: coords };
        segments = coords.map(function (c) { return { lat: c[1], lon: c[0] }; });
        origine = o.origine;
        destination = o.destination;
        arrivee = false;
        retraction = -1;
        trace = reducedMotion ? 1 : 0;
        traceActif = !reducedMotion;
        progression = false;
        colisAffiche = true;
        recentrerSurTrajet();
    }

    function afficherArrivee(dest, options) {
        options = options || {};
        if (dest) destination = dest;
        arrivee = true;
        colisAffiche = true;
        trace = options.immediat ? 0 : 1;
        traceActif = false;
        // La ligne se rétracte vers l'origine en laissant le point rouge
        retraction = reducedMotion ? 1 : 0;
        if (!geoTrajet) retraction = 1;
        recentrerSurDestination();
        redessiner();
    }

    function reinitialiser() {
        segments = []; geoTrajet = null;
        origine = null; destination = null;
        arrivee = false;
        trace = 0; traceActif = false; retraction = -1;
        progression = false;
        colisAffiche = false;
        animCentrage = null;
        zoomCible = 1;
        redessiner();
    }

    function recentrer() {
        animCentrage = null;
        zoomCible = cfg().ZOOM_RECENTRAGE;
        if (arrivee && destination) recentrerSurDestination();
        else if (geoTrajet) recentrerSurTrajet();
        else {
            zoomCible = 1;
            lancerCentrage(-cfg().INCLINAISON, lambda, 1);
        }
    }

    /* Cale le tracé du trajet sur une fraction (0..1). Sert à faire
       suivre au globe le décompte du chrono d'un dossier :
       0 = départ, 1 = arrivée estimée. */
    function afficherProgression(fraction) {
        if (!geoTrajet) return;
        trace = Math.max(0, Math.min(1, Number(fraction) || 0));
        traceActif = false;
        retraction = -1;
        progression = true;
        redessiner();
    }

    function pause() { enPause = true; }
    function reprendre() {
        enPause = false;
        lastFrame = 0;
        if (!enCours) boucle(maintenant());
    }

    /* ---------- Centrage animé ---------- */
    function recentrerSurTrajet() {
        const c = d3().geoCentroid(geoTrajet);          // [lon, lat]
        if (!c || isNaN(c[0]) || isNaN(c[1])) return;
        lancerCentrage(-c[0], -c[1], cfg().ZOOM_RECENTRAGE);
    }
    function recentrerSurDestination() {
        const dpt = destination || { lat: 0, lon: 0 };
        lancerCentrage(-dpt.lon, -dpt.lat, cfg().ZOOM_RECENTRAGE);
    }
    function lancerCentrage(lambdaCible, phiCible, zoomFinal) {
        const g = cfg();
        // Le chemin le plus court en longitude, pour éviter un demi-tour
        let lc = lambdaCible;
        while (lc - lambda > 180) lc -= 360;
        while (lc - lambda < -180) lc += 360;

        phiCible = Math.max(-(g.PHI_MAX || 60), Math.min(g.PHI_MAX || 60, phiCible));

        if (reducedMotion) {
            lambda = lc; phi = phiCible; zoom = zoomFinal; zoomCible = zoomFinal;
            redessiner();
            return;
        }
        animCentrage = {
            debut: maintenant(),
            dur: g.DUREE_RECENTRAGE,
            lambdaDepart: lambda, phiDepart: phi, zoomDepart: zoom,
            lambdaCible: lc, phiCible: phiCible, zoomCible: zoomFinal
        };
    }

    /* ============================================================
       BOUCLE D'ANIMATION
       ============================================================ */
    function boucle(now) {
        if (!ctx) return;
        enCours = true;
        if (enPause) { enCours = false; return; }
        if (!now || typeof now !== 'number') now = maintenant();

        // dt plafonné : après un onglet inactif, on ne saute pas d'une
        // rotation à l'autre.
        const dt = lastFrame ? Math.min(50, now - lastFrame) : 16.7;
        lastFrame = now;
        tempsAnim += dt;

        const g = cfg();
        if (animCentrage) {
            const t = Math.min(1, (now - animCentrage.debut) / animCentrage.dur);
            const e = easeInOut(t);
            lambda = animCentrage.lambdaDepart + (animCentrage.lambdaCible - animCentrage.lambdaDepart) * e;
            phi = animCentrage.phiDepart + (animCentrage.phiCible - animCentrage.phiDepart) * e;
            zoom = animCentrage.zoomDepart + (animCentrage.zoomCible - animCentrage.zoomDepart) * e;
            if (t >= 1) animCentrage = null;
        } else {
            zoom += (zoomCible - zoom) * Math.min(1, dt / 320);
            const peutTourner = (g.ROTATION_PENDANT_SUIVI || !colisAffiche) &&
                (now - derniereInteraction > g.DELAI_REPRISE_ROTATION);
            if (peutTourner && !reducedMotion) {
                lambda += g.VITESSE_ROTATION * dt / 1000;
                if (lambda > 360) lambda -= 360;
            }
            if (!pointeurActif && (Math.abs(velLambda) > 0.01 || Math.abs(velPhi) > 0.01)) {
                lambda -= velLambda * dt / 100;
                phi = Math.max(-(g.PHI_MAX || 60), Math.min(g.PHI_MAX || 60, phi + velPhi * dt / 100));
                velLambda *= 0.93; velPhi *= 0.93;
            }
        }

        if (traceActif) {
            trace += dt / g.DUREE_TRACER;
            if (trace >= 1) { trace = 1; traceActif = false; }
        }
        if (retraction >= 0 && retraction < 1 && !reducedMotion) {
            retraction += dt / g.DUREE_RETRACTION;
            if (retraction >= 1) retraction = 1;
        }

        redessiner();
        enCours = requestAnimationFrame(boucle);
    }

    function easeInOut(t) {
        return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    }

    /* ============================================================
       DESSIN
       ============================================================ */
    function redessiner() {
        if (!ctx) return;
        const g = cfg();

        /* La projection doit être réappliquée à CHAQUE image : la boucle
           d'animation modifie lambda / phi / zoom, et les chemins mis en
           cache (Path2D) ne changent que si la projection change.
           Sans cet appel en tête de redessiner(), le globe restait
           immobile alors que l'état continuait d'évoluer. */
        appliquerProjection();

        const r = R * zoom;

        ctx.clearRect(0, 0, W, H);            // 1 — canvas transparent
        if (g.AFFICHER_ETOILES) dessinerEtoiles(g, r);   // 2
        dessinerAtmosphere(g, r);                          // 3
        dessinerOcean(g, r);                               // 4

        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
        dessinerGraticule(g);                              // 5
        dessinerTerres(g, r);                              // 6
        dessinerLumiere(g, r);                             // 7
        dessinerTrajet(g, r);                              // 9
        ctx.restore();

        dessinerContour(g, r);                             // 8
    }

    function dessinerEtoiles(g, r) {
        const rm = r * 1.05;
        ctx.save();
        ctx.fillStyle = rgba(g.COULEUR_ETOILE, g.OPACITE_ETOILE || 0.3);
        for (let i = 0; i < ETOILES.length; i++) {
            const e = ETOILES[i];
            const x = e.x * W, y = e.y * H;
            const dx = x - cx, dy = y - cy;
            const d2 = dx * dx + dy * dy;
            if (d2 < r * r || d2 > rm * rm) continue;   // masquées par la sphère
            ctx.fillRect(x, y, e.s, e.s);
        }
        ctx.restore();
    }

    /* Halo atmosphérique : dégradé très doux, du bord de la sphère
       vers l'extérieur, jusqu'à s'éteindre complètement. La marge
       calculée dans redimensionner() garantit qu'il n'est jamais coupé. */
    function dessinerAtmosphere(g, r) {
        const exterieur = r * Math.max(1.12, g.MARGE_HALO || 1.16);
        const gr = ctx.createRadialGradient(cx, cy, r * 0.94, cx, cy, exterieur);
        gr.addColorStop(0, rgba(g.COULEUR_ATMOSPHERE, 0));
        gr.addColorStop(0.30, rgba(g.COULEUR_ATMOSPHERE, (g.OPACITE_ATMOSPHERE || 0.3) * 0.42));
        gr.addColorStop(0.55, rgba(g.COULEUR_ATMOSPHERE, g.OPACITE_ATMOSPHERE || 0.3));
        gr.addColorStop(1, rgba(g.COULEUR_ATMOSPHERE, 0));
        ctx.save();
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(cx, cy, exterieur, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function dessinerOcean(g, r) {
        const gr = ctx.createRadialGradient(
            cx - r * 0.25, cy - r * 0.30, r * 0.05,
            cx, cy, r
        );
        gr.addColorStop(0, g.COULEUR_OCEAN_CENTRE);
        gr.addColorStop(1, g.COULEUR_OCEAN_BORD);
        ctx.save();
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    /* Le graticule et les terres passent par d3.geoPath : c'est d3 qui
       découpe à l'horizon, gère l'antiméridien et rééchantillonne.
       Aucun culling maison. */
    function dessinerGraticule(g) {
        if (!graticule) return;
        ctx.save();
        ctx.strokeStyle = rgba(g.COULEUR_GRILLE, g.OPACITE_GRILLE || 0.055);
        ctx.lineWidth = 1;
        if (pGraticule) ctx.stroke(pGraticule);
        else { ctx.beginPath(); chemin(graticule); ctx.stroke(); }
        ctx.restore();
    }

    function dessinerTerres(g, r) {
        const geo = chargerTerres();
        if (!geo) return;
        enregistrer('terres', geo);   // sans effet hors mode vérification

        // Halo des terres : un trait large et très transparent, posé
        // sous le remplissage. Bien moins coûteux qu'une ombre portée,
        // et le décalage qu'elle produisait sur le liseré disparaît.
        ctx.save();
        ctx.lineJoin = 'round';

        // Halo des terres : un trait large et très transparent, posé
        // sous le remplissage. Bien moins coûteux qu'une ombre portée,
        // et le décalage qu'elle produisait sur le liseré disparaît.
        // Sur petit écran on s'en passe : c'est une passe de plus sur
        // 85 polygones, et le gain visuel y est marginal.
        if (!modeLeger) {
            ctx.strokeStyle = rgba(g.COULEUR_LISERE, g.OPACITE_HALO_TERRES || 0.16);
            ctx.lineWidth = g.EPAISSEUR_HALO_TERRES || 3.5;
            if (pTerres) ctx.stroke(pTerres);
            else { ctx.beginPath(); chemin(geo); ctx.stroke(); }
        }

        const gr = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.7, cy + r);
        gr.addColorStop(0, rgba(g.COULEUR_CONTINENT_CLAIR, 0.90));
        gr.addColorStop(1, rgba(g.COULEUR_CONTINENT_FONDE, 0.90));
        ctx.fillStyle = gr;
        if (pTerres) ctx.fill(pTerres);
        else { ctx.beginPath(); chemin(geo); ctx.fill(); }

        ctx.strokeStyle = rgba(g.COULEUR_LISERE, g.OPACITE_LISERE || 0.55);
        ctx.lineWidth = g.EPAISSEUR_LISERE || 0.8;
        if (pTerres) ctx.stroke(pTerres);
        else { ctx.beginPath(); chemin(geo); ctx.stroke(); }
        ctx.restore();
    }

    /* Ombre du pourtour + reflet en haut à gauche : c'est ce qui donne
       le volume. Appliqué APRÈS les terres, il assombrit aussi les
       côtes proches du bord (effet de fresnel inversé demandé). */
    function dessinerLumiere(g, r) {
        ctx.save();

        // Voile sombre du pourtour
        const ombre = ctx.createRadialGradient(cx, cy, r * 0.52, cx, cy, r);
        ombre.addColorStop(0, rgba(g.COULEUR_OMBRE_BORD, 0));
        ombre.addColorStop(0.72, rgba(g.COULEUR_OMBRE_BORD, 0.28));
        ombre.addColorStop(1, rgba(g.COULEUR_OMBRE_BORD, 0.80));
        ctx.fillStyle = ombre;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        // Reflet spéculaire, source de lumière en haut à gauche
        const lx = cx - r * 0.34, ly = cy - r * 0.38;
        const reflet = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 0.95);
        reflet.addColorStop(0, rgba(g.COULEUR_REFLET, 0.13));
        reflet.addColorStop(0.45, rgba(g.COULEUR_REFLET, 0.05));
        reflet.addColorStop(1, rgba(g.COULEUR_REFLET, 0));
        ctx.fillStyle = reflet;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    /* Contour doux : un trait large très pâle puis un trait fin.
       Pas de liseré cyan dur d'un pixel. */
    function dessinerContour(g, r) {
        ctx.save();
        ctx.strokeStyle = rgba(g.COULEUR_ATMOSPHERE, 0.14);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = rgba(g.COULEUR_ATMOSPHERE, 0.42);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
    }

    function dessinerTrajet(g, r) {
        if (!geoTrajet || !geoTrajet.coordinates.length) return;
        let n = geoTrajet.coordinates.length;
        if (arrivee && retraction >= 0) n = Math.floor(n * (1 - retraction));
        else if (trace < 1) n = Math.max(2, Math.floor(n * trace));
        if (n < 2) return;

        /* Progression pilotée par le chrono : on garde le trajet
           complet visible en fond, sinon la ligne s'arrête dans le
           vide et on ne comprend pas où va le colis. */
        if (progression && !arrivee) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = rgba(g.COULEUR_TRAJET, 0.16);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            chemin(geoTrajet);
            ctx.stroke();
            ctx.restore();
        }

        // Un objet distinct à chaque image : d3 rééchantillonne et
        // découpe le tronçon visible sur l'horizon tout seul.
        const partiel = { type: 'LineString', coordinates: geoTrajet.coordinates.slice(0, n) };

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = rgba(g.COULEUR_TRAJET, 0.30);
        ctx.lineWidth = 4;
        if (aPath2D) {
            // Un seul tracé pour le halo et la ligne : le trajet change à
            // chaque image, on ne le regénère donc pas deux fois.
            const p = new Path2D();
            if (!cheminTrajet) cheminTrajet = d3().geoPath(projection, p);
            else cheminTrajet.context(p);
            cheminTrajet(partiel);
            ctx.stroke(p);
            ctx.strokeStyle = g.COULEUR_TRAJET;
            ctx.lineWidth = 1.6;
            ctx.stroke(p);
        } else {
            ctx.beginPath(); chemin(partiel); ctx.stroke();
            ctx.strokeStyle = g.COULEUR_TRAJET;
            ctx.lineWidth = 1.6;
            ctx.beginPath(); chemin(partiel); ctx.stroke();
        }
        enregistrer('trajet', partiel);
        ctx.restore();

        /* Tête de progression : position estimée du colis le long du
           trajet, au bout de la partie déjà parcourue. */
        if (progression && !arrivee) {
            const tete = geoTrajet.coordinates[Math.min(n, geoTrajet.coordinates.length) - 1];
            marquer(g, tete[0], tete[1], g.COULEUR_TRAJET, 4);
        }

        // Point d'origine : visible seulement tant que le colis roule
        if (g.AFFICHER_POINT_ORIGINE && origine && !arrivee && !progression) {
            marquer(g, origine.lon, origine.lat, g.COULEUR_ORIGINE, 3);
        }

        if (!destination) return;
        const dp = projet(destination.lon, destination.lat);
        if (!dp) return;
        const couleur = arrivee ? g.COULEUR_ARRIVEE : g.COULEUR_TRAJET;

        ctx.save();
        const nb = reducedMotion ? 1 : (g.NOMBRE_ONDES || 3);
        const phase = (tempsAnim % g.PERIODE_ONDES) / g.PERIODE_ONDES;
        for (let i = 0; i < nb; i++) {
            const t = reducedMotion ? 0.55 : ((phase + i / nb) % 1);
            ctx.strokeStyle = rgba(couleur, (1 - t) * 0.7);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(dp.x, dp.y, 4 + t * 26, 0, Math.PI * 2);
            ctx.stroke();
        }
        const clignotement = (arrivee && !reducedMotion)
            ? (0.55 + 0.45 * Math.abs(Math.sin(tempsAnim / 260))) : 1;
        ctx.globalAlpha = clignotement;
        ctx.fillStyle = couleur;
        ctx.beginPath(); ctx.arc(dp.x, dp.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function marquer(g, lon, lat, couleur, rayon) {
        const p = projet(lon, lat);
        if (!p) return;
        ctx.save();
        ctx.fillStyle = couleur;
        ctx.beginPath(); ctx.arc(p.x, p.y, rayon, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    /* Projection d'un point.
       ATTENTION : appeler projection([lon, lat]) renvoie la position
       MIROIR des points situés derrière le globe — d3 n'applique le
       découpage qu'au flux de tracé, pas à l'appel direct. Sans le
       test d'angle ci-dessous, le point de destination apparaîtrait
       côté ant opposites quand le colis est à l'arrière-plan. */
    function projet(lon, lat) {
        const d = d3();
        // Sous-point de la vue : centre exact de l'hémisphère visible.
        if (d.geoDistance([lon, lat], [-lambda, -phi]) >= Math.PI / 2) return null;
        const p = projection([lon, lat]);
        if (!p || p.length < 2 || isNaN(p[0]) || isNaN(p[1])) return null;
        const r = R * zoom;
        const dx = p[0] - cx, dy = p[1] - cy;
        if (dx * dx + dy * dy > r * r + 1) return null;
        return { x: p[0], y: p[1] };
    }

    /* ---------- Couleur ---------- */
    function rgba(hex, a) {
        let h = String(hex || '#000').replace('#', '');
        if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
        const n = parseInt(h, 16) || 0;
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    /* ============================================================
       INTERACTION — glisser pour faire tourner
       ============================================================ */
    function brancherEvenements() {
        canvas.style.touchAction = 'pan-y';
        canvas.style.cursor = 'grab';

        function down(x, y) {
            pointeurActif = true;
            dernierX = x; dernierY = y;
            derniereInteraction = maintenant();
            animCentrage = null;    // le gesteprime sur le recentrage
            canvas.style.cursor = 'grabbing';
        }
        function move(x, y) {
            if (!pointeurActif) return;
            const dx = x - dernierX, dy = y - dernierY;
            const g = cfg();
            lambda -= dx * 0.35;
            phi = Math.max(-(g.PHI_MAX || 60), Math.min(g.PHI_MAX || 60, phi - dy * 0.35));
            velLambda = dx * 0.35;
            velPhi = dy * 0.35;
            dernierX = x; dernierY = y;
            derniereInteraction = maintenant();
        }
        function up() {
            pointeurActif = false;
            canvas.style.cursor = 'grab';
            derniereInteraction = maintenant();
        }

        // Pas d'écouteur 'wheel' : le défilement de la page reste libre
        if (window.PointerEvent) {
            canvas.addEventListener('pointerdown', function (e) { down(e.clientX, e.clientY); });
            canvas.addEventListener('pointermove', function (e) { move(e.clientX, e.clientY); });
            canvas.addEventListener('pointerup', up);
            canvas.addEventListener('pointercancel', up);
            canvas.addEventListener('pointerleave', up);
        } else {
            canvas.addEventListener('mousedown', function (e) { down(e.clientX, e.clientY); });
            canvas.addEventListener('mousemove', function (e) { move(e.clientX, e.clientY); });
            canvas.addEventListener('mouseup', up);
            canvas.addEventListener('touchstart', function (e) {
                if (e.touches[0]) down(e.touches[0].clientX, e.touches[0].clientY);
            }, { passive: true });
            canvas.addEventListener('touchmove', function (e) {
                if (e.touches[0]) move(e.touches[0].clientX, e.touches[0].clientY);
            }, { passive: true });
            canvas.addEventListener('touchend', up);
        }
    }

    /* ============================================================
       OUTILS DE VÉRIFICATION (PHASE 6)
       Utilisables depuis la console du navigateur :
         Globe._auditTour(15)   -> rapport de rotation, 24 pas
         Globe._mesurer(120)    -> ms par image
         Globe._capturer(true)  -> enregistre les contours tracés
       Utilisés par le test automatisé test_globe.js.
       ============================================================ */

    /* Capture des contours réellement dessinés. On réutilise le même
       d3.geoPath en lui échangeant le contexte (methode .context()),
       ce qui garantit que l'on mesure exactement ce qui est affiché. */
    let capture = null;

    function contexteCapture() {
        const contours = [];
        const cap = {
            contours: contours,
            courant: null,
            moveTo(x, y) {
                if (cap.courant && cap.courant.length > 1) contours.push(cap.courant);
                cap.courant = [{ x: x, y: y }];
            },
            lineTo(x, y) { if (cap.courant) cap.courant.push({ x, y }); },
            closePath() { cap.finir(); },
            arc(x, y) { if (cap.courant) cap.courant.push({ x, y }); },
            /* d3.geoPath ne signale PAS la fin d'un trace de ligne au
               contexte : seul closePath() est appele, et seulement pour
               les polygones. Sans ce vidage explicite, le dernier
               contour — donc LE SEUL contour d'un LineString, comme le
               trajet d'un colis — etait perdu. */
            finir() {
                if (cap.courant && cap.courant.length > 1) contours.push(cap.courant);
                cap.courant = null;
            }
        };
        return cap;
    }

    function enregistrer(etiquette, geo) {
        if (!capture || !geo) return;
        const cap = contexteCapture();
        chemin.context(cap);
        chemin(geo);
        chemin.context(ctx);
        cap.finir();
        if (cap.contours.length) capture[etiquette] = cap.contours;
    }

    function auditTour(pasDeg) {
        pasDeg = pasDeg || 15;
        const saved = lambda;
        const rapport = [];
        for (let a = 0; a < 360; a += pasDeg) {
            lambda = a;
            capture = {};
            redessiner();
            rapport.push({ angle: a, stats: capture });
        }
        capture = null;
        lambda = saved;
        redessiner();
        return rapport;
    }

    function mesurer(n) {
        n = n || 120;
        // On fait réellement tourner le globe pendant la mesure : sans
        // cela, les Path2D en cache seraient réutilisés tels quels et le
        // résultat ne mesurerait que le remplissage, pas le rendu.
        const lambda0 = lambda;
        const t0 = maintenant();
        for (let i = 0; i < n; i++) {
            lambda = lambda0 + i * 0.1;
            redessiner();
        }
        lambda = lambda0;
        redessiner();
        const t1 = maintenant();
        return { images: n, totalMs: t1 - t0, msParImage: (t1 - t0) / n };
    }

    function capturer(actif) { capture = actif ? {} : null; return !!capture; }

    /* Réglage manuel de l'état, pour le débogage en console et pour les
       tests automatiques (avancer le tracé, forcer une orientation…). */
    function debug(reglage) {
        if (reglage) {
            if (typeof reglage.lambda === 'number') lambda = reglage.lambda;
            if (typeof reglage.phi === 'number') phi = reglage.phi;
            if (typeof reglage.trace === 'number') { trace = reglage.trace; traceActif = false; }
            if (typeof reglage.retraction === 'number') { retraction = reglage.retraction; }
            if (typeof reglage.arrivee === 'boolean') arrivee = reglage.arrivee;
            animCentrage = null;
        }
        return { lambda: lambda, phi: phi, zoom: zoom, trace: trace,
                 retraction: retraction, arrivee: arrivee };
    }

    /* ============================================================
       EXPOSITION — l'API publique ne change pas
       ============================================================ */
    return {
        init: init,
        afficherTrajet: afficherTrajet,
        afficherArrivee: afficherArrivee,
        reinitialiser: reinitialiser,
        recentrer: recentrer,
        afficherProgression: afficherProgression,
        pause: pause,
        reprendre: reprendre,
        setHauteur: setHauteur,
        estArrivee: function () { return arrivee; },
        // outils de diagnostic
        _auditTour: auditTour,
        _mesurer: mesurer,
        _capturer: capturer,
        _debug: debug,
        _etat: function () {
            return { lambda: lambda, phi: phi, zoom: zoom, W: W, R: R,
                     donneesOK: donneesOK, arrivee: arrivee };
        }
    };
})();
