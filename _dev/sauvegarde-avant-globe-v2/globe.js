/* ============================================================
   VyRixcoli — globe.js
   Moteur du globe 3D en Canvas 2D. Aucune dépendance externe.

   Choix technique : projection orthographique écrite à la main
   plutôt que d3-geo. En file:// (double-clic), un script classique
   sans module ES ni appel réseau est la solution la plus fiable ;
   d3-geo aurait apporté ~40 Ko pour un seul besoin (projeter des
   points et des tracés), ici inutile.

   Projection orthographique centrée sur (lat0, lon0) :
     x = R · cos(lat) · sin(lon − lon0)
     y = R · (cos(lat0)·sin(lat) − sin(lat0)·cos(lat)·cos(lon − lon0))
   Visible si cos(c) > SEUIL où c est l'angle central.
   ============================================================ */

window.Globe = (function () {
    'use strict';

    const D2R = Math.PI / 180;
    const SEUIL = 0.02;   // ignore la frangeethods ultra-fine du bord

    /* ---------- État ---------- */
    let canvas = null;
    let ctx = null;
    let W = 0, H = 0, DPR = 1;
    let R = 200;                  // rayon de la sphère en pixels
    let cx = 0, cy = 0;

    let rotLat = 18, rotLon = 0;
    let velLat = 0, velLon = 0;

    let zoom = 1;
    let zoomCible = 1;

    let pointeurActif = false;
    let derniereX = 0, derniereY = 0;
    let derniereInteraction = 0;
    let enPause = false;
    let colisAffiche = false;

    let segments = [];
    let trace = 0;
    let traceActif = false;
    let retraction = -1;

    let origine = null;
    let destination = null;
    let arrivee = false;
    let tempsAnim = 0;

    let reducedMotion = false;
    let enCours = false;
    let lastFrame = 0;
    let animCentrage = null;

    let observateur = null;
    let io = null;

    /* ---------- Petits écrans : allègement des effets ---------- */
    let modeLeger = false;

    /* ---------- Étoiles : positions calculées une seule fois ---------- */
    const ETOILES = (function () {
        const list = [];
        for (let i = 0; i < 46; i++) {
            // Générateur déterministe (pas de Math.random à chaque frame)
            const a = (i * 137.508) % 360;
            const rr = ((i * 61) % 97) / 97;
            list.push({
                x: (Math.sin(a * D2R) * 0.5 + 0.5),
                y: rr,
                s: 0.4 + ((i * 17) % 10) / 10
            });
        }
        return list;
    })();

    /* ---------- Dégradés mis en cache ---------- */
    let gradSphere = null;
    let gradAtmo = null;
    let gradContinent = null;
    let zoomDesDegrades = -1;

    function invaliderCache() {
        gradSphere = gradAtmo = gradContinent = null;
        zoomDesDegrades = -1;
    }

    /* ============================================================
       INITIALISATION
       ============================================================ */
    function init(cv, options) {
        options = options || {};
        canvas = cv;
        if (!canvas || !canvas.getContext) return false;
        try { ctx = canvas.getContext('2d'); } catch (e) { return false; }
        if (!ctx) return false;

        reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        redimensionner();

        const parent = canvas.parentElement || canvas;
        if (typeof ResizeObserver !== 'undefined') {
            observateur = new ResizeObserver(redimensionner);
            observateur.observe(parent);
        } else {
            window.addEventListener('resize', redimensionner);
        }

        if (typeof IntersectionObserver !== 'undefined') {
            io = new IntersectionObserver(function (entries) {
                if (!entries[0].isIntersecting) { enPause = true; }
                else if (!document.hidden) { reprendre(); }
            }, { threshold: 0.01 });
            io.observe(canvas);
        }

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) { enPause = true; }
            else if (visible()) { reprendre(); }
        });

        brancherEvenements();

        rotLat = (typeof options.lat === 'number') ? options.lat : 18;
        rotLon = (typeof options.lon === 'number') ? options.lon : 0;

        lastFrame = 0;
        boucle((typeof performance !== 'undefined' ? performance.now() : Date.now()));
        return true;
    }

    function visible() {
        if (!canvas) return false;
        const r = canvas.getBoundingClientRect();
        return r.bottom > 0 && r.top < (window.innerHeight || 0);
    }

    /* ---------- Taille : canvas CARRÉ (évite tout décalage) ---------- */
    function redimensionner() {
        if (!canvas) return;
        const parent = canvas.parentElement || canvas;
        const rect = parent.getBoundingClientRect();
        const petit = window.innerWidth <= 768;
        // La densité d'interpolation dépend du mode : un changement de
        // mode invalide le cache des terres pré-calculées.
        if (modeLeger !== petit) { terresPretraitees = null; }
        modeLeger = petit;

        DPR = Math.min(window.devicePixelRatio || 1, petit ? 1.5 : 2);

        // On impose un carré : largeur = hauteur = plus grand côté utile
        const dispo = Math.max(240, Math.min(rect.width || 240, 560));
        const cote = Math.round(_hauteurForcee ? Math.min(dispo, _hauteurForcee) : dispo);

        W = cote;
        H = cote;
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

        cx = W / 2;
        cy = H / 2;

        /* Le rayon de base doit déjà tenir dans le canvas UNE FOIS
           zoomé au maximum (le halo occupe r × 1,22) : sinon
           l'atmosphère est tronquée pendant le recentrage. */
        const zoomMax = Math.max(1, CONFIG_G().ZOOM_RECENTRAGE || 1);
        R = (W / 2) * 0.80 / zoomMax;

        invaliderCache();
        redessiner();
    }

    let _hauteurForcee = null;
    function setHauteur(h) { _hauteurForcee = h; redimensionner(); }

    /* ---------- Projections ---------- */
    function projet(lat, lon) {
        const la = lat * D2R;
        const lo = (lon - rotLon) * D2R;
        const la0 = rotLat * D2R;
        const sinLa = Math.sin(la), cosLa = Math.cos(la);
        const cosC = sinLa0(la0) * sinLa + cosLa0(la0) * cosLa * Math.cos(lo);
        const r = R * zoom;
        return {
            x: cx + r * cosLa * Math.sin(lo),
            y: cy - r * (cosLa0(la0) * sinLa - sinLa0(la0) * cosLa * Math.cos(lo)),
            cosC: cosC,
            visible: cosC > SEUIL
        };
    }
    // Petites fonctions pour éviter des recalculs répétés dans la boucle
    function sinLa0(v) { return Math.sin(v); }
    function cosLa0(v) { return Math.cos(v); }

    /* ============================================================
       MATHÉMATIQUES DU TRAJET
       ============================================================ */
    function vers3D(lat, lon) {
        const la = lat * D2R, lo = lon * D2R;
        return { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la) };
    }
    function depuis3D(p) {
        const r = Math.hypot(p.x, p.y, p.z) || 1;
        return { lat: Math.asin(p.z / r) / D2R, lon: Math.atan2(p.y, p.x) / D2R };
    }

    function grandCercle(a, b, n) {
        const A = vers3D(a.lat, a.lon), B = vers3D(b.lat, b.lon);
        const dot = Math.min(1, Math.max(-1, A.x * B.x + A.y * B.y + A.z * B.z));
        const omega = Math.acos(dot);
        const pts = [];
        if (omega < 1e-6) return [a];
        const sinO = Math.sin(omega);
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const f1 = Math.sin((1 - t) * omega) / sinO;
            const f2 = Math.sin(t * omega) / sinO;
            pts.push(depuis3D({
                x: A.x * f1 + B.x * f2,
                y: A.y * f1 + B.y * f2,
                z: A.z * f1 + B.z * f2
            }));
        }
        return pts;
    }

    function construireTrajet(orig, dest, etapes) {
        const densite = modeLeger ? 40 : 70;
        const pts = [{ lat: orig.lat, lon: orig.lon }];
        let precedent = orig;
        const intermediaires = (etapes && etapes.length) ? etapes : [];
        for (let k = 0; k < intermediaires.length; k++) {
            const seg = grandCercle(precedent, intermediaires[k], densite);
            for (let i = 1; i < seg.length; i++) pts.push(seg[i]);
            precedent = intermediaires[k];
        }
        const seg = grandCercle(precedent, dest, densite + 24);
        for (let i = 1; i < seg.length; i++) pts.push(seg[i]);
        return pts;
    }

    /* ============================================================
       API PUBLIQUE
       ============================================================ */
    function afficherTrajet(o) {
        if (!ctx || !o || !o.origine || !o.destination) return;
        segments = construireTrajet(o.origine, o.destination, o.etapes || null);
        origine = o.origine;
        destination = o.destination;
        arrivee = false;
        retraction = -1;
        trace = reducedMotion ? 1 : 0;
        traceActif = !reducedMotion;
        colisAffiche = true;
        zoomCible = CONFIG_G().ZOOM_RECENTRAGE;
        if (reducedMotion) { zoom = zoomCible; } else { zoom = 1; }
        recentrerSurTrajet();
    }

    function afficherArrivee(dest, options) {
        options = options || {};
        if (!ctx) return;
        if (dest) destination = dest;
        arrivee = true;
        colisAffiche = true;
        if (options.immediat) {
            trace = 0;
            traceActif = false;
            retraction = reducedMotion ? 1 : 0;
            recentrerSurDestination();
        } else {
            trace = 1;
            traceActif = false;
            retraction = reducedMotion ? 1 : 0;   // démarre à 0 → se rétracte
            if (!segments.length) retraction = 1;
            recentrerSurDestination();
        }
        redessiner();
    }

    function reinitialiser() {
        segments = [];
        origine = null;
        destination = null;
        arrivee = false;
        trace = 0;
        traceActif = false;
        retraction = -1;
        colisAffiche = false;
        animCentrage = null;
        zoom = 1; zoomCible = 1;
        redessiner();
    }

    function recentrer() {
        if (arrivee && destination) recentrerSurDestination();
        else if (segments.length) recentrerSurTrajet();
        else redessiner();
    }

    function pause() { enPause = true; }
    function reprendre() {
        enPause = false;
        lastFrame = 0;
        if (!enCours) boucle((typeof performance !== 'undefined' ? performance.now() : Date.now()));
    }

    /* ---------- Centrage animé ---------- */
    function lancerCentrage(latCible, lonCible, zoomFinal) {
        if (reducedMotion) {
            rotLat = latCible;
            rotLon = normaliserLon(lonCible);
            zoom = zoomFinal;
            redessiner();
            return;
        }
        let lonC = lonCible;
        while (lonC - rotLon > 180) lonC -= 360;
        while (lonC - rotLon < -180) lonC += 360;
        animCentrage = {
            debut: (typeof performance !== 'undefined' ? performance.now() : Date.now()),
            dur: CONFIG_G().DUREE_RECENTRAGE,
            latDepart: rotLat, lonDepart: rotLon,
            latCible: latCible, lonCible: lonC,
            zoomDepart: zoom, zoomCible: zoomFinal
        };
    }

    function normaliserLon(l) { return ((l + 540) % 360) - 180; }

    function recentrerSurTrajet() {
        let lat = 20, lon = 0;
        if (segments.length) {
            const milieu = segments[Math.floor(segments.length / 2)];
            lat = milieu.lat; lon = milieu.lon;
        } else if (destination) { lat = destination.lat; lon = destination.lon; }
        lancerCentrage(lat, lon, CONFIG_G().ZOOM_RECENTRAGE);
    }

    function recentrerSurDestination() {
        const d = destination || { lat: 0, lon: 0 };
        lancerCentrage(d.lat, d.lon, CONFIG_G().ZOOM_RECENTRAGE);
    }

    /* ============================================================
       BOUCLE D'ANIMATION
       ============================================================ */
    function boucle(now) {
        if (!ctx) return;
        enCours = true;
        if (enPause) { enCours = false; return; }
        if (!now || typeof now !== 'number') now = (typeof performance !== 'undefined' ? performance.now() : Date.now());

        // dt plafonné : évite les sauts après un onglet inactif
        const dt = lastFrame ? Math.min(50, now - lastFrame) : 16.7;
        lastFrame = now;
        tempsAnim += dt;

        if (animCentrage) {
            const t = Math.min(1, (now - animCentrage.debut) / animCentrage.dur);
            const e = easeInOut(t);
            rotLat = animCentrage.latDepart + (animCentrage.latCible - animCentrage.latDepart) * e;
            rotLon = animCentrage.lonDepart + (animCentrage.lonCible - animCentrage.lonDepart) * e;
            zoom = animCentrage.zoomDepart + (animCentrage.zoomCible - animCentrage.zoomDepart) * e;
            if (t >= 1) animCentrage = null;
        } else {
            zoom += (zoomCible - zoom) * Math.min(1, dt / 320);
            const g = CONFIG_G();
            const peutTourner = (g.ROTATION_PENDANT_SUIVI || !colisAffiche) &&
                ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - derniereInteraction > g.DELAI_REPRISE_ROTATION);
            if (peutTourner) rotLon += g.VITESSE_ROTATION * dt / 1000;
            if (!pointeurActif && (Math.abs(velLon) > 0.01 || Math.abs(velLat) > 0.01)) {
                rotLon += velLon * dt / 100;
                rotLat = Math.max(-89, Math.min(89, rotLat + velLat * dt / 100));
                velLon *= 0.93; velLat *= 0.93;
            }
        }

        if (traceActif) {
            trace += dt / CONFIG_G().DUREE_TRACER;
            if (trace >= 1) { trace = 1; traceActif = false; }
        }
        if (retraction >= 0 && retraction < 1 && !reducedMotion) {
            retraction += dt / CONFIG_G().DUREE_RETRACTION;
            if (retraction >= 1) retraction = 1;
        }

        redessiner();
        enCours = requestAnimationFrame(boucle);
    }

    function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

    /* ============================================================
       DESSIN
       ============================================================ */
    function redessiner() {
        if (!ctx) return;
        const g = CONFIG_G();

        /* Le rayon AFFICHÉ vaut R × zoom. Toute la chaîne de dessin
           (halo, sphère, masque, continents, route) doit utiliser ce
           même rayon : sinon, au recentrage (zoom 1,35) les continents
           débordent du masque et se retrouvent coupées net par un
           cercle — c'était le décalage visible. */
        const r = R * zoom;

        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = g.COULEUR_FOND;
        ctx.fillRect(0, 0, W, H);
        if (g.AFFICHER_ETOILES) dessinerEtoiles(g, r);

        // Les dégradés dépendent du rayon courant : on les reconstruit
        // seulement quand celui-ci change de façon perceptible.
        if (!gradAtmo || Math.abs(zoom - zoomDesDegrades) > 0.002) {
            gradAtmo = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.22);
            gradAtmo.addColorStop(0, hexAlpha(g.COULEUR_ATMOSPHERE, 0));
            gradAtmo.addColorStop(0.45, hexAlpha(g.COULEUR_ATMOSPHERE, 0.20));
            gradAtmo.addColorStop(1, hexAlpha(g.COULEUR_ATMOSPHERE, 0));
            gradSphere = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
            gradSphere.addColorStop(0, g.COULEUR_SPHERE_CENTRE);
            gradSphere.addColorStop(1, g.COULEUR_SPHERE_BORD);
            zoomDesDegrades = zoom;
        }
        ctx.fillStyle = gradAtmo;
        ctx.beginPath(); ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = gradSphere;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
        dessinerGrille(g);
        dessinerTerres(g);
        dessinerLimbe(g);
        dessinerTrajet(g);
        ctx.restore();

        ctx.strokeStyle = hexAlpha(g.COULEUR_ATMOSPHERE, 0.5);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }

    function dessinerEtoiles(g, r) {
        ctx.save();
        ctx.fillStyle = hexAlpha(g.COULEUR_ETOILE, 0.30);
        const rMax = r * 1.22;
        for (let i = 0; i < ETOILES.length; i++) {
            const s = ETOILES[i];
            const x = s.x * W;
            const y = s.y * H;
            const dx = x - cx, dy = y - cy;
            if (dx * dx + dy * dy > rMax * rMax) continue;
            ctx.fillRect(x, y, s.s, s.s);
        }
        ctx.restore();
    }

    function dessinerGrille(g) {
        ctx.save();
        ctx.strokeStyle = hexAlpha(g.COULEUR_GRILLE, g.OPACITE_GRILLE);
        ctx.lineWidth = 1;
        const pas = modeLeger ? 6 : 3;
        ctx.beginPath();
        for (let lat = -75; lat <= 75; lat += 15) {
            for (let lon = -180; lon <= 180; lon += pas) {
                const p = projet(lat, lon);
                if (p.visible) { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 0.01, p.y); }
            }
        }
        for (let lon = -180; lon < 180; lon += 15) {
            for (let lat = -90; lat <= 90; lat += pas) {
                const p = projet(lat, lon);
                if (p.visible) { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 0.01, p.y); }
            }
        }
        ctx.stroke();
        ctx.restore();
    }

    /* ---------- Prétraitement des terres (une seule fois) ---------- */
    let terresPretraitees = null;

    /* Un anneau source peut repasser par un sommet déjà visité : c'est
       le cas quand plusieurs contours qui se touchent ont été
       concaténés (Eurasie, share le point (71, 25) trois fois).
       Canvas remplit avec la règle « nonzero » : deux boucles de sens
       opposés s'annulent et laissent un trou qui apparaît et disparaît
       en fonction de la rotation. On découpe donc l'anneau en
       sous-anneaux simples au niveau de chaque sommet répété. */
    function decomposer(pts) {
        const morceaux = [];
        let chaine = [];
        for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            let j = -1;
            for (let k = 0; k < chaine.length; k++) {
                if (chaine[k].lat === p.lat && chaine[k].lon === p.lon) { j = k; break; }
            }
            if (j >= 0) {
                if (chaine.length - j >= 3) morceaux.push(chaine.slice(j));
                chaine.length = j;   // on repart de ce sommet
            }
            chaine.push(p);
        }
        if (chaine.length >= 3) morceaux.push(chaine.slice());
        return morceaux;
    }

    /* Déploiement des longitudes puis densification ADAPTATIVE.

       Le dépliement accumule le plus court chemin de chaque arête, ce
       qui produit des longitudes continues, éventuellement hors
       [-180, 180]. Sans importance pour le dessin : la projection
       n'utilise que sin() et cos(), qui sont périodiques — un point à
       200° est parfaitement défini. On supprime ainsi toute coupure à
       l'antiméridien, qui faisait apparaître un trait en travers du
       globe.

       Le nombre de points par arête dépend de sa longueur RÉELLE en
       degrés d'arc : une arête de 80° (Siberie) est découpée en
       autant de segments qu'il faut, une arête de 3° n'en prend que
       deux. Une densification fixe, elle, laissait des pas de 13°,
       soit 20 px d'un coup à l'écran — c'était le « décalage » visible
       quand l'Eurasie tournait. */
    function densifier(pts, pasDeg) {
        const m = pts.length;
        const lo = new Array(m);
        lo[0] = pts[0].lon;
        for (let i = 1; i < m; i++) {
            let d = pts[i].lon - pts[i - 1].lon;
            if (d > 180) d -= 360;
            else if (d < -180) d += 360;
            lo[i] = lo[i - 1] + d;
        }
        // Arête de fermeture : on repart par le chemin le plus court
        let fermeture = lo[m - 1] - lo[0];
        if (fermeture > 180) fermeture -= 360;
        else if (fermeture < -180) fermeture += 360;

        const dense = [];
        for (let i = 0; i < m; i++) {
            const j = (i + 1) % m;
            const latA = pts[i].lat, latB = pts[j].lat;
            const lonA = lo[i];
            const lonB = (j === 0) ? lonA + fermeture : lo[j];
            const latM = (latA + latB) / 2;
            const span = Math.max(Math.abs(latB - latA),
                                  Math.abs(lonB - lonA) * Math.cos(latM * D2R));
            const n = Math.max(2, Math.min(90, Math.ceil(span / pasDeg)));
            for (let k = 0; k < n; k++) {
                const t = k / n;
                dense.push({
                    lat: latA + (latB - latA) * t,
                    lon: lonA + (lonB - lonA) * t
                });
            }
        }
        return dense;
    }

    function preparerTerres() {
        if (terresPretraitees) return terresPretraitees;
        const src = window.MONDE_TERRES || [];
        /* Pas maximal, en degrés d'arc, entre deux points projetés.
           2° donne environ 6 px d'écart sur un globe de 448 px de
           diamètre : en dessous du seuil où l'œil perçoit un
           décrochage pendant la rotation. */
        const pasDeg = modeLeger ? 3 : 2;
        const anneaux = [];
        for (let a = 0; a < src.length; a++) {
            const plat = src[a];
            const pts = [];
            for (let i = 0; i < plat.length; i += 2) pts.push({ lat: plat[i], lon: plat[i + 1] });
            if (pts.length < 3) continue;
            const morceaux = decomposer(pts);
            for (let m = 0; m < morceaux.length; m++) {
                if (morceaux[m].length < 3) continue;
                anneaux.push(densifier(morceaux[m], pasDeg));
            }
        }
        terresPretraitees = anneaux;
        return terresPretraitees;
    }

    /* Deux passes de dessin des terres.

       Une seule passe créerait un « pop » : dès qu'un sommet franchit
       l'horizon, tout le tronçon visible disparaît d'un bloc et la terre
       réapparaît par morceaux. En dessinant d'abord la face cachée de
       façon très transparente, la terre s'estompe en franchissant le
       bord au lieu de disparaître — la rotation paraît continue. */
    function dessinerTerres(g) {
        const anneaux = preparerTerres();
        if (!gradContinent) {
            gradContinent = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
            gradContinent.addColorStop(0, hexAlpha(g.COULEUR_CONTINENT_CLAIR, 0.92));
            gradContinent.addColorStop(1, hexAlpha(g.COULEUR_CONTINENT_FONCE, 0.92));
        }
        ctx.save();
        ctx.fillStyle = gradContinent;
        ctx.lineJoin = 'round';
        // Remplissage et contour partagent EXACTEMENT le même chemin :
        // un fill puis un stroke sur des tracés différents laisse des
        // fissures d'un pixel le long des côtes.
        tracerTerres(anneaux, g, true);
        tracerTerres(anneaux, g, false);
        ctx.restore();
    }

    function tracerTerres(anneaux, g, arriere) {
        ctx.globalAlpha = arriere ? (g.OPACITE_TERRES_FAR || 0.16) : 1;
        ctx.strokeStyle = hexAlpha(g.COULEUR_LISERE, arriere ? 0.10 : 0.40);
        ctx.lineWidth = arriere ? 0.7 : 0.9;

        for (let a = 0; a < anneaux.length; a++) {
            const pts = anneaux[a];
            const n = pts.length;
            let ouvert = false, debut = null;

            /* On démarre le parcours sur un point de la face OPPOSÉE.
               Ainsi tout tronçon visible est nécessairement refermé par
               l'horizon. Avec un parcours linéaire, un anneau qui
               entre dans l'hémisphère au milieu de sa liste ne
               retrouvait jamais sa sortie et se refermait par une corde
               de plusieurs centaines de pixels en travers du globe. */
            let depart = 0;
            for (let i = 0; i < n; i++) {
                const p = projet(pts[i].lat, pts[i].lon);
                const cote = arriere ? (p.cosC < -SEUIL) : (p.cosC > SEUIL);
                if (!cote) { depart = i; break; }
            }

            ctx.beginPath();
            // n itérations : la dernière traite l'arête de fermeture
            for (let k = 0; k <= n; k++) {
                const pt = pts[(depart + k) % n];
                const prec = (k > 0) ? pts[(depart + k - 1) % n] : null;
                const p = projet(pt.lat, pt.lon);
                const cote = arriere ? (p.cosC < -SEUIL) : (p.cosC > SEUIL);

                if (!cote) {
                    if (ouvert) {
                        /* Le contour sort de l'hémisphère : on termine le
                           tronçon exactement SUR le limbe. Au dernier
                           sommet, qui est en retrait du bord, la coupure
                           resterait visible. */
                        const sortie = prec ? pointSurLimbe(prec, pt) : null;
                        if (sortie) ctx.lineTo(sortie.x, sortie.y);
                        fermerSurLimbe(debut, sortie);
                        ctx.fill(); ctx.stroke();
                    }
                    ouvert = false; debut = null;
                    continue;
                }

                if (!ouvert) {
                    /* Le contour entre dans l'hémisphère visible : on
                       démarre pile sur le limbe, sinon il resterait un
                       minuscule coin vide entre le bord et la côte. */
                    const entree = prec ? pointSurLimbe(prec, pt) : null;
                    debut = entree ? entree : p;
                    ctx.moveTo(debut.x, debut.y);
                    if (entree) ctx.lineTo(p.x, p.y);
                    ouvert = true;
                } else {
                    ctx.lineTo(p.x, p.y);
                }
            }

            if (ouvert) {
                /* Anneau entierement visible : on referme sur le point
                   de depart. Aucun arc de limbe ici — et pour cause, le
                   point final n'est pas sur le cercle : son angle autour
                   du centre serait indéfini près des pôles. */
                ctx.lineTo(debut.x, debut.y);
                ctx.fill(); ctx.stroke();
            }
        }
        ctx.globalAlpha = 1;
    }

    /* Intersection exacte d'une arête avec le plan de l'horizon.

       Entre le dernier sommet visible A et le premier invisible B, le
       contour traverse le bord du globe. On calcule le point exact de
       ce croisement : il se projette pile sur le cercle du limbe, ce
       qui rend la coupure invisible. */
    let _n = null, _nCle = null;
    function normalHorizon() {
        const cle = rotLat + ':' + rotLon;
        if (_n && _nCle === cle) return _n;
        _n = vers3D(rotLat, rotLon);
        _nCle = cle;
        return _n;
    }
    function pointSurLimbe(aGeo, bGeo) {
        const n = normalHorizon();
        const A = vers3D(aGeo.lat, aGeo.lon), B = vers3D(bGeo.lat, bGeo.lon);
        const dA = A.x * n.x + A.y * n.y + A.z * n.z;
        const den = (B.x - A.x) * n.x + (B.y - A.y) * n.y + (B.z - A.z) * n.z;
        if (Math.abs(den) < 1e-9) return null;
        let t = -dA / den;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        return projet(...Object.values(depuis3D({
            x: A.x + (B.x - A.x) * t,
            y: A.y + (B.y - A.y) * t,
            z: A.z + (B.z - A.z) * t
        })));
    }

    /* Ferme un tronçon en longeant le cercle du limbe.

       Relier le dernier point au premier par une CORDE couperait la
       sphère en diagonale : c'était LA source des décalages, 277 px
       d'un coup quand un continent franchissait le bord. On suit donc
       le cercle lui-même.

       L'arc à parcourir fait toujours moins de 90° (vérifié sur une
       rotation complète des 24 sous-anneaux) : le sens le plus court
       est donc toujours le bon, aucune ambiguïté à trancher. */
    function fermerSurLimbe(debut, sortie) {
        if (!sortie) { ctx.lineTo(debut.x, debut.y); return; }
        const r = R * zoom;
        let d = Math.atan2(debut.y - cy, debut.x - cx) - Math.atan2(sortie.y - cy, sortie.x - cx);
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;

        const aFin = Math.atan2(sortie.y - cy, sortie.x - cx);
        const pas = Math.max(1, Math.min(48, Math.ceil(Math.abs(d) / (4 * D2R))));
        for (let i = 1; i < pas; i++) {
            const ang = aFin + d * (i / pas);
            ctx.lineTo(cx + r * Math.cos(ang), cy + r * Math.sin(ang));
        }
        ctx.lineTo(debut.x, debut.y);
    }

    /* Fondu du limbe : masque la coupure de l'horizon et donne
       l'épaisseur optique d'une sphère. */
    function dessinerLimbe(g) {
        const r = R * zoom;
        if (r <= 0) return;
        ctx.save();
        ctx.translate(cx, cy);
        const gr = ctx.createRadialGradient(0, 0, r * 0.86, 0, 0, r);
        gr.addColorStop(0, hexAlpha(g.COULEUR_SPHERE_BORD, 0));
        gr.addColorStop(0.65, hexAlpha(g.COULEUR_SPHERE_BORD, 0.42));
        gr.addColorStop(1, hexAlpha(g.COULEUR_SPHERE_BORD, 0.92));
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function dessinerTrajet(g) {
        // Point d'origine
        if (g.AFFICHER_POINT_ORIGINE && origine && !arrivee) {
            const p = projet(origine.lat, origine.lon);
            if (p.visible) {
                ctx.save();
                ctx.shadowColor = hexAlpha(g.COULEUR_ORIGINE, 0.85);
                ctx.shadowBlur = 8;
                ctx.fillStyle = g.COULEUR_ORIGINE;
                ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
        }

        // Ligne
        if (segments.length && (!arrivee || retraction < 1)) {
            let upto;
            if (arrivee && retraction >= 0) upto = Math.floor(segments.length * (1 - retraction));
            else if (trace < 1) upto = Math.max(1, Math.floor(segments.length * trace));
            else upto = segments.length;

            if (upto >= 1) {
                ctx.save();
                ctx.strokeStyle = g.COULEUR_TRAJET;
                ctx.lineWidth = 1.5;
                ctx.lineJoin = 'round';
                ctx.lineCap = 'round';
                ctx.shadowColor = hexAlpha(g.COULEUR_TRAJET, 0.6);
                ctx.shadowBlur = 4;
                ctx.beginPath();
                let ouvert = false;
                for (let i = 0; i < upto; i++) {
                    const p = projet(segments[i].lat, segments[i].lon);
                    if (!p.visible) { ouvert = false; continue; }
                    if (!ouvert) { ctx.moveTo(p.x, p.y); ouvert = true; }
                    else ctx.lineTo(p.x, p.y);
                }
                ctx.stroke();
                ctx.restore();
            }
        }

        // Destination + ondes
        if (destination) {
            const p = projet(destination.lat, destination.lon);
            if (p.visible) {
                const couleur = arrivee ? g.COULEUR_ARRIVEE : g.COULEUR_TRAJET;
                const phase = (tempsAnim % g.PERIODE_ONDES) / g.PERIODE_ONDES;
                const nb = reducedMotion ? 1 : g.NOMBRE_ONDES;
                ctx.save();
                for (let i = 0; i < nb; i++) {
                    const t = reducedMotion ? 0.55 : ((phase + i / nb) % 1);
                    const rayon = 4 + t * 26;
                    ctx.strokeStyle = hexAlpha(couleur, (1 - t) * 0.7);
                    ctx.lineWidth = 1.2;
                    ctx.beginPath(); ctx.arc(p.x, p.y, rayon, 0, Math.PI * 2); ctx.stroke();
                }
                const clign = (arrivee && !reducedMotion) ? (0.55 + 0.45 * Math.abs(Math.sin(tempsAnim / 260))) : 1;
                ctx.shadowColor = hexAlpha(couleur, 0.9);
                ctx.shadowBlur = 10;
                ctx.globalAlpha = clign;
                ctx.fillStyle = couleur;
                ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
        }
    }

    function hexAlpha(hex, a) {
        let h = String(hex).replace('#', '');
        if (h.length === 3) h = h.split('').map(c => c + c).join('');
        const n = parseInt(h, 16) || 0;
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    /* ---------- Événements ---------- */
    function brancherEvenements() {
        canvas.style.touchAction = 'pan-y';
        canvas.style.cursor = 'grab';

        function nowMs() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); }

        function down(x, y) {
            pointeurActif = true;
            derniereX = x; derniereY = y;
            derniereInteraction = nowMs();
            annulerCentrage();
            canvas.style.cursor = 'grabbing';
        }
        function move(x, y) {
            if (!pointeurActif) return;
            const dx = x - derniereX, dy = y - derniereY;
            rotLon -= dx * 0.35;
            rotLat = Math.max(-89, Math.min(89, rotLat + dy * 0.35));
            velLon = -dx * 0.35;
            velLat = dy * 0.35;
            derniereX = x; derniereY = y;
            derniereInteraction = nowMs();
        }
        function up() {
            pointeurActif = false;
            canvas.style.cursor = 'grab';
            derniereInteraction = nowMs();
        }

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
        // Pas d'écouteur 'wheel' : le défilement de la page reste libre
    }

    function annulerCentrage() { animCentrage = null; }

    function CONFIG_G() { return CONFIG.GLOBE; }

    /* ---------- Exposition ---------- */
    return {
        init: init,
        afficherTrajet: afficherTrajet,
        afficherArrivee: afficherArrivee,
        reinitialiser: reinitialiser,
        recentrer: recentrer,
        pause: pause,
        reprendre: reprendre,
        setHauteur: setHauteur,
        estArrivee: function () { return arrivee; }
    };
})();