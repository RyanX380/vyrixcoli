/* Convertit les videos .webm en .mp4.

   Playwright n'ecrit qu'en WebM/VP9. Ca passe dans Chrome, Edge,
   Firefox et VLC — mais pas dans le lecteur de Windows, ni dans
   WhatsApp, qui refuse le format. Pour partager une demonstration du
   site, le MP4 est le seul format qui passe partout.

   Le ffmpeg de Playwright ne sait pas encoder en H.264 : c'est un
   brique minimale, fournie uniquement pour compresser les captures.
   On utilise donc un ffmpeg complet, installe dans _dev et qui ne
   touche a rien du systeme.
*/

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FFMPEG = 'E:/VyRixcoli/_dev/node_modules/ffmpeg-static/ffmpeg.exe';
const VIDEOS = 'E:/VyRixcoli/_dev/captures/videos';

if (!fs.existsSync(FFMPEG)) {
    console.log('\n  ffmpeg complet introuvable : ' + FFMPEG);
    console.log('  Lancez : cd _dev && npm install ffmpeg-static\n');
    process.exit(1);
}

const fichiers = fs.readdirSync(VIDEOS).filter(f => f.endsWith('.webm'));
if (!fichiers.length) {
    console.log('\n  aucune video .webm a convertir dans ' + VIDEOS + '\n');
    process.exit(1);
}

console.log('\n=== CONVERSION EN MP4 ===\n');

let totalAvant = 0, totalApres = 0;

for (const f of fichiers) {
    const source = path.join(VIDEOS, f);
    const cible = path.join(VIDEOS, f.replace(/\.webm$/, '.mp4'));

    try {
        execFileSync(FFMPEG, [
            '-hide_banner', '-loglevel', 'error', '-y',
            '-i', source,
            '-c:v', 'libx264',
            '-preset', 'slow',
            '-crf', '26',            /* 26 : fichier leger, qualite visuelle inchangee a l'ecran */
            '-pix_fmt', 'yuv420p',   /* indispensable pour etre lu par WhatsApp et les telephones */
            '-movflags', '+faststart',
            '-an',                   /* ces videos n'ont pas de son */
            cible
        ], { stdio: 'pipe' });
    } catch (e) {
        console.log('  ' + f + ' : ECHEC — ' + String(e.message).split('\n').slice(0, 2).join(' '));
        continue;
    }

    const koAvant = Math.round(fs.statSync(source).size / 1024);
    const koApres = Math.round(fs.statSync(cible).size / 1024);
    totalAvant += koAvant;
    totalApres += koApres;

    console.log('  ' + f.padEnd(26) + String(koAvant).padStart(5) + ' Ko  ->  ' +
        String(koApres).padStart(5) + ' Ko   ' + cible.replace(/^.*[/\\]/, ''));
}

console.log('\n  total : ' + Math.round(totalAvant / 1024) + ' Mo -> ' + Math.round(totalApres / 1024) + ' Mo');

/* ---------- Une seule video de tout le site ----------

   Les chapitres sont plus regarderables qu'un long metrage, mais la
   demande naturelle est « une video ». On assemble les cinq : meme
   codec, meme resolution, aucun reencodage — la concatenation ne
   perd donc rien de qualite.

   On n'assemble que les chapitres d'un meme format : melanger le
   telephone et le PC donnerait des images qui sautent d'une taille a
   l'autre a chaque changement de plan. */

for (const prefixe of ['', 'pc-']) {
    const chapitres = fs.readdirSync(VIDEOS)
        .filter(f => /^\d.*\.mp4$/.test(f))
        .map(f => (prefixe ? prefixe + f : f))
        .filter(f => fs.existsSync(path.join(VIDEOS, f)))
        .sort();

    if (!chapitres.length) continue;

    const liste = path.join(VIDEOS, '_ordre.txt');
    fs.writeFileSync(liste, chapitres.map(f =>
        "file '" + path.join(VIDEOS, f).replace(/\\/g, '/') + "'").join('\n'), 'utf8');

    const nom = prefixe ? 'vyrixcoli-visite-complete-pc.mp4' : 'vyrixcoli-visite-complete.mp4';
    const complete = path.join(VIDEOS, nom);

    try {
        execFileSync(FFMPEG, [
            '-hide_banner', '-loglevel', 'error', '-y',
            '-f', 'concat', '-safe', '0', '-i', liste,
            '-c', 'copy',
            '-movflags', '+faststart',
            complete
        ], { stdio: 'pipe' });
        const ko = Math.round(fs.statSync(complete).size / 1024);
        console.log('  video unique : ' + nom + '  (' + ko + ' Ko, ' + chapitres.length + ' chapitres)');
    } catch (e) {
        console.log('  video unique : ECHEC — ' + String(e.message).split('\n')[0]);
    }
    fs.unlinkSync(liste);
}

console.log('  dossier : _dev/captures/videos/');
