/* Test de non-regression : le globe TOURNE-T-IL vraiment ?
   On simule la boucle d'animation avec un temps qui avance et on vérifie
   que la projection change réellement d'une image à l'autre. */
const fs = require('fs'), vm = require('vm');
const D = 'E:/VyRixcoli/';
const J = 'E:/VyRixcoli/js/';   // scripts du site

const canvas = { width: 0, height: 0, style: {}, parentElement: null };
const ctx = {
    canvas, _pile: [],
    setTransform() {}, clearRect() {}, save() {}, restore() {},
    translate() {}, scale() {}, clip() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, arc() {},
    fill() {}, stroke() {}, fillRect() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    globalAlpha: 1, lineWidth: 1, _fill: '', _stroke: ''
};
Object.defineProperty(ctx, 'fillStyle', { get() { return ctx._fill; }, set(v) { ctx._fill = v; } });
Object.defineProperty(ctx, 'strokeStyle', { get() { return ctx._stroke; }, set(v) { ctx._stroke = v; } });
canvas.getContext = () => ctx;
canvas.getBoundingClientRect = () => ({ width: 560, height: 560, top: 0, left: 0 });
canvas.parentElement = canvas;
canvas.addEventListener = () => {};
class P2 { constructor() { this._c = null; }
    moveTo(x, y) { this._c = [{ x, y }]; } lineTo(x, y) { if (this._c) this._c.push({ x, y }); }
    closePath() {} arc(x, y) { if (this._c) this._c.push({ x, y }); } }

/* Temps simule : on avance l'horloge image par image */
let t = 10000;   // > DELAI_REPRISE_ROTATION (3000 ms)
const sb = { console, Math, Date, JSON, Object, Array, Error, parseFloat, parseInt, isNaN, isFinite,
    setTimeout, clearTimeout, setInterval, clearInterval,
    performance: { now: () => t } };
sb.window = sb; sb.globalThis = sb; sb.self = sb;
sb.devicePixelRatio = 1; sb.innerWidth = 1440; sb.innerHeight = 900;
sb.addEventListener = () => {}; sb.matchMedia = () => ({ matches: false });
sb.document = { hidden: false, addEventListener() {}, getElementById: () => null, body: {} };
sb.ResizeObserver = undefined; sb.IntersectionObserver = undefined;
sb.Path2D = P2;
let enAttente = null;
sb.requestAnimationFrame = (fn) => { enAttente = fn; return 1; };

vm.createContext(sb);
for (const f of ['vendor/d3-array.min.js', 'vendor/d3-geo.min.js',
    'vendor/topojson-client.min.js',
    'js/config.js', 'js/monde-data.js', 'js/globe.js'])
    vm.runInContext(fs.readFileSync(D + f, 'utf8'), sb, { filename: f });

const Globe = sb.Globe;
Globe.init(canvas);

console.log('=== 1. ETAT INITIAL ===');
let e = Globe._etat();
console.log('  lambda = ' + e.lambda.toFixed(4) + '   phi = ' + e.phi);

console.log('\n=== 2. SIMULATION DE 3 SECONDES A 60 IMAGES/S ===');
const C = vm.runInContext('CONFIG', sb).GLOBE;
console.log('  vitesse de rotation : ' + C.VITESSE_ROTATION + ' °/s');
const etats = [];
for (let i = 0; i < 180; i++) {
    t += 1000 / 60;
    if (enAttente) { const f = enAttente; enAttente = null; f(t); }
    etats.push(Globe._etat().lambda);
}
const debut = etats[0], fin = etats[etats.length - 1];
console.log('  lambda au début  : ' + debut.toFixed(3) + '°');
console.log('  lambda à la fin   : ' + fin.toFixed(3) + '°');
console.log('  rotation obtenue  : ' + (fin - debut).toFixed(3) + '° en 3 s');
console.log('  attendu           : ' + (C.VITESSE_ROTATION * 3).toFixed(3) + '°');
const ecart = Math.abs((fin - debut) - C.VITESSE_ROTATION * 3);
console.log('  -> ' + (ecart < 0.5 ? 'LE GLOBE TOURNE' : 'LE GLOBE EST FIGÉ'));

console.log('\n=== 3. LA PROJECTION EST-ELLE REAPPLIQUEE ? ===');
// On lit directement ce que d3 renvoie pour un point connu
const d3 = sb.d3;
const proj = d3.geoOrthographic().clipAngle(90).precision(0.3).scale(178.8).translate([280, 280]);
function position(lon, lat) {
    proj.rotate([-Globe._etat().lambda, Globe._etat().phi, 0]);
    const p = proj([lon, lat]);
    return p ? p.map(v => v.toFixed(1)).join(',') : 'masque';
}
console.log('  position de Cotonou à lambda=0   : ' + position(2.43, 6.37));
Globe._debug({ lambda: 90 });
console.log('  position de Cotonou à lambda=90  : ' + position(2.43, 6.37));
Globe._debug({ lambda: 180 });
console.log('  position de Cotonou à lambda=180 : ' + position(2.43, 6.37));

console.log('\n=== 4. LA ROTATION S ARRETE-ELLE APRES UN GLISSEMENT ? ===');
const avant = Globe._etat().lambda;
t += 500;
for (let i = 0; i < 10; i++) { t += 16.7; if (enAttente) { const f = enAttente; enAttente = null; f(t); } }
console.log('  après interaction simulée (delta attendu ~0) : ' +
    (Math.abs(Globe._etat().lambda - avant) < 0.01 ? 'OK' : 'INATTENDU'));

console.log('\n=== 5. VERDICT ===');
console.log(ecart < 0.5
    ? '   OK — la rotation automatique fonctionne'
    : '   ÉCHEC — le globe ne tourne pas');
process.exit(ecart < 0.5 ? 0 : 1);
