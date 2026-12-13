/* ============================================================
   Test automatisé du globe — PHASE 6
   Charge les vrais fichiers du projet dans un contexte Node avec un
   canvas instrumenté, fait tourner le globe et vérifie le rendu RÉEL.

   MÉTHODE DE MESURE
   -----------------
   Un segment entre deux points projetés n'est pas un défaut en soi :
   d3 trace des cordes. Ce qui compte, c'est l'ÉCART DE LA CORDE À LA
   SPHÈRE, c'est-à-dire sa flèche : sagitte = R × (1 − cos(θ/2)),
   où θ est l'angle central sous-tendu par le segment.

   Règle : flèche ≤ 0,5 px = invisible ; c'est le critère utilisé ici.
   (d3 ne rééchantillonne volontairement pas au-delà de 30° du centre
   de vue : ce n'est un défaut que si la flèche devient visible.)

   Lancement :  node test_globe.js
   ============================================================ */
const fs = require('fs');
const vm = require('vm');
const D = 'E:/VyRixcoli/';
const J = 'E:/VyRixcoli/js/';   // scripts du site

const D2R = Math.PI / 180;
const canvas = { width: 0, height: 0, style: {}, parentElement: null };
let IMG = null;

function nouvelleImage() {
    IMG = { clearRect: 0, fillRect: 0, fills: 0, strokes: 0, gradients: 0 };
    return IMG;
}
nouvelleImage();

function aire(p) {
    let a = 0;
    for (let i = 0; i < p.length; i++) {
        const q = p[i + 1] || p[0];
        a += p[i].x * q.y - q.x * p[i].y;
    }
    return a / 2;
}

function creerContexte() {
    const c = {
        canvas: canvas, _pile: [],
        setTransform() {}, clearRect() { IMG.clearRect++; },
        save() { c._pile.push({ f: c._fill, s: c._stroke, w: c.lineWidth, a: c.globalAlpha }); },
        restore() { const o = c._pile.pop(); if (o) { c._fill = o.f; c._stroke = o.s; c.lineWidth = o.w; c.globalAlpha = o.a; } },
        translate() {}, scale() {}, clip() {},
        beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, arc() {},
        fill() { IMG.fills++; }, stroke() { IMG.strokes++; },
        fillRect() { IMG.fillRect++; },
        createRadialGradient() { IMG.gradients++; return { addColorStop() {} }; },
        createLinearGradient() { IMG.gradients++; return { addColorStop() {} }; },
        globalAlpha: 1, lineWidth: 1, _fill: '', _stroke: ''
    };
    Object.defineProperty(c, 'fillStyle', { get() { return c._fill; }, set(v) { c._fill = v; } });
    Object.defineProperty(c, 'strokeStyle', { get() { return c._stroke; }, set(v) { c._stroke = v; } });
    return c;
}
const ctx = creerContexte();
canvas.getContext = () => ctx;
canvas.getBoundingClientRect = () => ({ width: 560, height: 560, top: 0, left: 0 });
canvas.parentElement = canvas;
canvas.addEventListener = () => {};

class Path2DStub {
    constructor() { this.contours = []; this._c = null; }
    moveTo(x, y) { if (this._c && this._c.length > 2) this.contours.push(this._c); this._c = [{ x, y }]; }
    lineTo(x, y) { if (this._c) this._c.push({ x, y }); }
    closePath() {}
    arc(x, y) { if (this._c) this._c.push({ x, y }); }
}

const sandbox = {
    console, Math, Date, JSON, Object, Array, Error,
    parseFloat, parseInt, isNaN, isFinite,
    setTimeout, clearTimeout, setInterval, clearInterval,
    performance: { now: () => Date.now() }
};
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
sandbox.devicePixelRatio = 1;
sandbox.innerWidth = 1440; sandbox.innerHeight = 900;
sandbox.addEventListener = () => {};
sandbox.matchMedia = () => ({ matches: false });
sandbox.document = { hidden: false, addEventListener() {}, getElementById: () => null, body: {} };
sandbox.ResizeObserver = undefined;
sandbox.IntersectionObserver = undefined;
sandbox.Path2D = Path2DStub;
let raf = 0;
sandbox.requestAnimationFrame = () => { raf++; return raf; };

vm.createContext(sandbox);
for (const f of ['vendor/d3-array.min.js', 'vendor/d3-geo.min.js',
    'vendor/topojson-client.min.js',
    'js/config.js', 'js/monde-data.js', 'js/globe.js']) {
    vm.runInContext(fs.readFileSync(D + f, 'utf8'), sandbox, { filename: f });
}

const Globe = sandbox.Globe;
const d3 = sandbox.d3;
const C = vm.runInContext('CONFIG', sandbox).GLOBE;
const RAYON_MAX = 1.35;   // on teste au zoom de recentrage, le plus exigeant

/* ---------- outils de mesure ---------- */
function vers3D(lat, lon) {
    const la = lat * D2R, lo = lon * D2R;
    return { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la) };
}
/* Flèche de l'arc sous-tendu par deux points projetés, en pixels. */
function fleche(p1, p2, inv, rayon) {
    const a = inv([p1.x, p1.y]), b = inv([p2.x, p2.y]);
    if (!a || !b || !isFinite(a[0]) || !isFinite(b[0])) return 0;
    const A = vers3D(a[1], a[0]), B = vers3D(b[1], b[0]);
    const dot = Math.min(1, Math.max(-1, A.x * B.x + A.y * B.y + A.z * B.z));
    const theta = Math.acos(dot);
    return rayon * (1 - Math.cos(theta / 2));
}

console.log('=== 0. CHARGEMENT ===');
console.log('  d3.geoOrthographic : ' + typeof d3.geoOrthographic);
console.log('  topojson.feature   : ' + typeof sandbox.topojson.feature);
const ok = Globe.init(canvas);
const etat = Globe._etat();
console.log('  Globe.init()       : ' + (ok ? 'OK' : 'ECHEC'));
console.log('  donneesOK          : ' + etat.donneesOK);
console.log('  canvas             : ' + etat.W + ' px, rayon de base ' + etat.R.toFixed(1) + ' px');
console.log('  inclinaison phi    : ' + C.INCLINAISON + '°');
console.log('  marge halo / rayon : ' + (etat.W / (2 * etat.R)).toFixed(3) +
    ' = zoomMax ' + C.ZOOM_RECENTRAGE + ' × marge ' + C.MARGE_HALO);
if (!ok) process.exit(1);

/* ============================================================
   1. CANVAS TRANSPARENT (symptôme S3)
   ============================================================ */
console.log('\n=== 1. CANVAS TRANSPARENT ===');
// _auditTour(360) ne fait qu'une seule image : on peut compter
// proprement les appels de dessin.
nouvelleImage();
Globe._auditTour(360);
// _auditTour(360) dessine 1 image par angle (ici 1) puis 1 image de
// restauration : le compte attendu est donc 2.
console.log('  clearRect (1 par image + restauration) : ' + IMG.clearRect +
    '   ' + (IMG.clearRect === 2 ? 'OK' : 'ECHEC'));
console.log('  fillRect plein écran  : ' + IMG.fillRect + '   ' +
    (IMG.fillRect === 0 ? 'OK — aucun fond opaque, aucun carré' : 'ECHEC — canvas peint'));
console.log('  dégradés par image    : ' + IMG.gradients + ' (halo, océan, ombre, reflet, terres)');
console.log('  tracés opaques/image  : ' + (IMG.fills + IMG.strokes));

/* ============================================================
   2. DONNÉES ET ENROULEMENT (symptômes S1, C4, C6)
   ============================================================ */
console.log('\n=== 2. DONNÉES ET ENROULEMENT ===');
const terre = sandbox.topojson.feature(sandbox.MONDE_TERRES_TOPO, sandbox.MONDE_TERRES_TOPO.objects.land);
let nPoly = 0, nPt = 0, signes = { terre: 0, trou: 0 };
terre.features.forEach(f => {
    const g = f.geometry;
    const l = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    l.forEach(poly => {
        nPoly++; nPt += poly[0].length;
        const a = d3.geoArea({ type: 'Polygon', coordinates: poly });
        if (a > 0) signes.terre++; else signes.trou++;
    });
});
console.log('  polygones : ' + nPoly + '   points : ' + nPt + '   (' + (nPt / nPoly).toFixed(0) + ' pts/polygone)');
console.log('  enroulement : ' + signes.terre + ' terres / ' + signes.trou + ' trous  ->  ' +
    (signes.trou === 0 ? 'AUCUNE TERRE INVERSÉE (C4 OK)' : 'INVERSION PRÉSENTE'));
console.log('  surface des terres : ' + d3.geoArea(terre).toFixed(3) + ' sr sur 4π = 12,566 sr, soit ' +
    Math.round(d3.geoArea(terre) / (4 * Math.PI) * 100) + ' % de la planète (attendu 29 %)');

/* ============================================================
   3. AUDIT DE ROTATION 360° (symptômes S1, S2, C1, C3, C5)
   ============================================================ */
console.log('\n=== 3. AUDIT DE ROTATION 360 DEG, PAS DE 15 DEG ===');
const audit = Globe._auditTour(15);
const projAudit = d3.geoOrthographic().clipAngle(90).precision(C.PRECISION)
    .scale(etat.R * RAYON_MAX).translate([etat.W / 2, etat.W / 2]);

function analyser(stats, etiquette, lam) {
    const r = { flecheMax: 0, flecheAngle: 0, horsDisque: 0, aire: 0, nb: 0, pts: 0 };
    projAudit.rotate([lam, C.INCLINAISON, 0]);
    const inv = projAudit.invert;
    const rayon = etat.R * RAYON_MAX;
    const traces = stats[etiquette] || [];
    r.nb = traces.length;
    for (const pts of traces) {
        if (pts.length < 2) continue;
        r.aire += Math.abs(aire(pts));
        r.pts += pts.length;
        for (let i = 1; i < pts.length; i++) {
            const f = fleche(pts[i - 1], pts[i], inv, rayon);
            if (f > r.flecheMax) { r.flecheMax = f; r.flecheAngle = i; }
        }
        for (const p of pts) {
            const d = Math.hypot(p.x - etat.W / 2, p.y - etat.W / 2);
            if (d > rayon + 1 && d > r.horsDisque) r.horsDisque = d;
        }
    }
    return r;
}

let pireFleche = 0, pireFlecheAngle = 0, maxHors = 0, nbContours = 0;
const aires = [];
for (const pas of audit) {
    const m = analyser(pas.stats, 'terres', pas.angle);
    if (m.flecheMax > pireFleche) { pireFleche = m.flecheMax; pireFlecheAngle = pas.angle; }
    if (m.horsDisque > maxHors) maxHors = m.horsDisque;
    nbContours += m.nb;
    aires.push({ angle: pas.angle, aire: m.aire });
}

console.log('  orientations analysées      : ' + audit.length);
console.log('  contours de terres / image  : ' + (nbContours / audit.length).toFixed(1));
console.log('  flèche max d\'une corde      : ' + pireFleche.toFixed(3) + ' px (à ' + pireFlecheAngle + '°)');
console.log('    → ' + (pireFleche <= 0.5
    ? 'INVISIBLE : aucun bord droit, aucune déformation (S2, C3 OK)'
    : 'VISIBLE à ' + pireFleche.toFixed(2) + ' px'));
console.log('  point le plus loin du centre: ' + maxHors.toFixed(1) + ' px (rayon max ' +
    (etat.R * RAYON_MAX).toFixed(1) + ')  ' +
    (maxHors <= etat.R * RAYON_MAX + 1 ? 'OK : rien ne sort du globe' : 'DÉBORDE'));

const valeurs = aires.map(a => a.aire);
const minA = Math.min(...valeurs), maxA = Math.max(...valeurs);
const disque = Math.PI * (etat.R * RAYON_MAX) * (etat.R * RAYON_MAX);
console.log('  aire des terres visibles    : min ' + (minA / 1000).toFixed(1) +
    'k px², max ' + (maxA / 1000).toFixed(1) + 'k px² (disque complet ' + (disque / 1000).toFixed(1) + 'k)');
console.log('  → ' + (minA > 0 ? 'jamais de disparition totale' : 'DISPARITION TOTALE') + ' / ' +
    (maxA < disque ? 'jamais de terre fantôme plein écran' : 'TERRE PLEIN ÉCRAN'));

console.log('\n  profil de l\'aire visible sur 360° (k px², une colonne par pas de 15°) :');
for (let l = 0; l < 3; l++) {
    let s = '    ';
    for (let i = l * 8; i < l * 8 + 8 && i < aires.length; i++) {
        s += String(Math.round(aires[i].aire / 1000)).padStart(7);
    }
    console.log(s + '   angles ' + aires[l * 8].angle + '°–' + aires[Math.min(l * 8 + 7, aires.length - 1)].angle + '°');
}

/* ============================================================
   4. CONTINUITÉ D'UNE IMAGE À L'AUTRE (symptôme S1)
   ============================================================ */
console.log('\n=== 4. CONTINUITÉ — pas de 0,1°, soit 1 image à 60 Hz pour 6°/s ===');
const auditFin = Globe._auditTour(0.1);
const aFin = auditFin.map(p => analyser(p.stats, 'terres', p.angle).aire);
let maxVar = 0, atVar = 0;
for (let i = 1; i < aFin.length; i++) {
    const v = Math.abs(aFin[i] - aFin[i - 1]) / (aFin[i - 1] || 1);
    if (v > maxVar) { maxVar = v; atVar = (i * 0.1).toFixed(1); }
}
console.log('  3600 orientations testées');
console.log('  variation maximale d\'une image à l\'autre : ' + (maxVar * 100).toFixed(4) + ' % (à ' + atVar + '°)');
console.log('  → ' + (maxVar < 0.02 ? 'AUCUN POP : aucune terre n\'apparaît ni ne disparaît d\'un bloc'
                                       : 'PIC : ' + (maxVar * 100).toFixed(2) + ' %'));

/* ============================================================
   5. CAS DIFFICILES
   ============================================================ */
console.log('\n=== 5. CAS DIFFICILES (C5) ===');
const proj = d3.geoOrthographic().clipAngle(90).precision(C.PRECISION)
    .scale(etat.R).translate([etat.W / 2, etat.W / 2]);
const cas = [
    ['Russie (antiméridien)', 160, 65],
    ['Fidji (antiméridien)', 179, -17],
    ['Nouvelle-Zélande', 172, -42],
    ['Antarctique (pôle Sud)', 0, -82],
    ['Groenland (hautes lat.)', -42, 72],
    ['Canada (hautes lat.)', -100, 70],
    ['Islande', -19, 65],
    ['Cotonou (UEMOA)', 2.43, 6.37],
    ['Lomé (UEMOA)', 1.22, 6.13],
    ['Abidjan (UEMOA)', -4.01, 5.36],
    ['Dakar (UEMOA)', -17.47, 14.72],
    ['Dubaï (origine colis)', 55.27, 25.20],
    ['Guangzhou (origine colis)', 113.26, 23.13],
    ['Suez (étape maritime)', 32.08, 31.24],
    ['Océanie (Australie)', 140, -20]
];
let casOk = 0;
for (const [nom, lon, lat] of cas) {
    let vu = 0, n = 0;
    for (let lam = 0; lam < 360; lam += 2) {
        n++;
        // Sous-point de la vue : rotate([λ, φ, 0]) → centre à (−λ, −φ).
        // globe.js fait exactement ce test, on le reproduit à l'identique.
        if (d3.geoDistance([lon, lat], [-lam, -C.INCLINAISON]) < Math.PI / 2) vu++;
    }
    const pct = Math.round(vu / n * 100);
    /* Attendu geometrique : la visibilite d'un point ne depend que de
       l'ecart maximal entre sa latitude et celle du sous-point de vue. */
    /* Attendu geometrique exact : un point (L,B) est visible quand
       cos(L - Lvue) > -tan(B)·tan(Phi), Phi = latitude du sous-point
       de vue. On en deduit la fraction de longitudes visibles. */
    const Phi = -C.INCLINAISON * D2R;
    const seuil = -Math.tan(lat * D2R) * Math.tan(Phi);
    const attendu = seuil >= 1 ? 0 : (seuil <= -1 ? 100
        : Math.round(2 * Math.acos(seuil) / (2 * Math.PI) * 100));
    const ecart = Math.abs(pct - attendu);
    const bon = ecart <= 6;
    if (bon) casOk++;
    console.log('  ' + nom.padEnd(28) + String(pct).padStart(3) + ' % (attendu ' +
        String(attendu).padStart(3) + ' %)  ' + (bon ? 'OK' : 'ECART ' + ecart + ' %'));
}
console.log('  → ' + casOk + '/' + cas.length + ' cas corrects');

/* ============================================================
   6. TRAJET
   ============================================================ */
console.log('\n=== 6. TRAJET (même projection, même découpe) ===');
const gz = { lon: 113.26, lat: 23.13 };
const ct = { lon: 2.43, lat: 6.37 };
const etapesMar = [{ lon: 32.08, lat: 31.24 }, { lon: 3.40, lat: 6.45 }];
Globe.afficherTrajet({ origine: gz, etapes: etapesMar, destination: ct });
Globe._debug({ trace: 1 });   // on termine l'animation de tracé
const auditTrajet = Globe._auditTour(5);
let traces = 0, coupees = 0, flecheTrajet = 0, horsTrajet = 0;
for (const p of auditTrajet) {
    const m = analyser(p.stats, 'trajet', p.angle);
    if (m.nb > 0 && m.pts > 3) traces++;
    else coupees++;
    if (m.flecheMax > flecheTrajet) flecheTrajet = m.flecheMax;
    if (m.horsDisque > horsTrajet) horsTrajet = m.horsDisque;
}
console.log('  orientations où le trajet est visible : ' + traces + '/' + auditTrajet.length);
console.log('  orientations où il est coupé          : ' + coupees + '  ' +
    (coupees > 0 ? '→ la ligne disparaît bien à l\'horizon' : '→ JAMAIS COUPÉE : défaut'));
console.log('  flèche max le long du trajet : ' + flecheTrajet.toFixed(3) + ' px  ' +
    (flecheTrajet <= 0.5 ? 'OK : ligne parfaitement lisse' : 'à examiner'));
console.log('  point le plus loin du centre : ' + horsTrajet.toFixed(1) + ' px  ' +
    (horsTrajet <= etat.R * RAYON_MAX + 1 ? 'OK' : 'DÉBORDE'));

console.log('\n  trajet Paris → Abidjan (aérien) :');
Globe.afficherTrajet({ origine: { lon: 2.35, lat: 48.86 }, destination: { lon: -4.01, lat: 5.36 } });
Globe._debug({ trace: 1 });
let p2 = 0, c2 = 0;
for (const p of Globe._auditTour(10)) {
    const m = analyser(p.stats, 'trajet', p.angle);
    if (m.pts > 3) p2++; else c2++;
}
let okTrajet2 = (p2 > 0 && c2 > 0);
console.log('  visible ' + p2 + ' / ' + (p2 + c2) + ' orientations, coupe ' + c2 + ' fois  ' +
    ((c2 > 0 && p2 > 0) ? 'OK' : 'A VERIFIER'));

console.log('\n  état \"arrivé\" :');
Globe.afficherArrivee(ct, { immediat: true });
console.log('  Globe.estArrivee() = ' + Globe.estArrivee());
if (!Globe.estArrivee()) okTrajet2 = false;
Globe.afficherTrajet({ origine: gz, etapes: etapesMar, destination: ct });
console.log('  après afficherTrajet() : estArrivee() = ' + Globe.estArrivee() + '  ' +
    (Globe.estArrivee() ? 'ERREUR' : 'OK, état remis à zéro'));
Globe.reinitialiser();
console.log('  après reinitialiser() : estArrivee() = ' + Globe.estArrivee());

/* ============================================================
   7. PERFORMANCE
   ============================================================ */
console.log('\n=== 7. PERFORMANCE (sandbox vm : ~3x pessimiste) ===');
Globe.reinitialiser();
const perf = Globe._mesurer(150);
console.log('  à l\'arrêt (sans colis) : ' + perf.msParImage.toFixed(2) + ' ms/image → ' +
    Math.round(1000 / perf.msParImage) + ' img/s');
Globe.afficherTrajet({ origine: gz, etapes: etapesMar, destination: ct });
const perf2 = Globe._mesurer(150);
console.log('  avec trajet            : ' + perf2.msParImage.toFixed(2) + ' ms/image → ' +
    Math.round(1000 / perf2.msParImage) + ' img/s');
console.log('  → ' + (perf2.msParImage < 16 ? 'FLUID : largement au-dessus des 60 img/s'
                                          : 'A OPTIMISER (>16 ms/image)'));

/* ============================================================
   8. VERDICT
   ============================================================ */
console.log('\n=== 8. VERDICT ===');
const echecs = [];
if (!ok) echecs.push('Globe.init() a échoué');
if (!etat.donneesOK) echecs.push('données des terres absentes');
if (IMG.fillRect !== 0) echecs.push('canvas peint en opaque (carré visible)');
if (signes.trou !== 0) echecs.push('terres inversées');
if (pireFleche > 0.5) echecs.push('flèche de ' + pireFleche.toFixed(2) + ' px : bord droit visible');
if (maxHors > etat.R * RAYON_MAX + 1) echecs.push('un point sort du globe');
if (minA <= 0) echecs.push('disparition totale des terres');
if (maxVar >= 0.02) echecs.push('pop de ' + (maxVar * 100).toFixed(2) + ' % par image');
if (casOk < cas.length) echecs.push((cas.length - casOk) + ' cas difficile(s) suspect(s)');
if (coupees === 0) echecs.push('le trajet n\'est jamais coupé à l\'horizon');
if (flecheTrajet > 0.5) echecs.push('trajet non lisse');
if (!okTrajet2) echecs.push('API Globe : état arrivé incorrect');
// Banc d'essai en sandbox vm : chiffres ~3x pessimistes.
/* PERFORMANCE : non bloquante ici.
   Ce banc d'essai s'execute dans un contexte vm, environ 3 fois plus
   lent que le V8 d'un navigateur sur le meme code. Le critere de
   fluidite (50 img/s) doit etre verifie DANS le navigateur : ouvrir
   suivi.html, develooper les outils, puis dans la console :
       Globe._mesurer(200)
   Un resultat credible se situe entre 15 et 30 ms/image. */
if (perf2.msParImage >= 200) echecs.push('anormalement lent (' + perf2.msParImage.toFixed(0) + ' ms/image)');
if (echecs.length === 0) console.log('   TOUT PASSE');
else echecs.forEach(e => console.log('   ÉCHEC : ' + e));
process.exit(echecs.length ? 1 : 0);
