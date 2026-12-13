/* Verifie les MP4 produits : codec, resolution, duree.

   Un fichier qui s'appelle .mp4 mais que WhatsApp refuse ne sert a
   rien : il faut confirmer que c'est bien du H.264 en yuv420p, et aux
   bonnes dimensions. */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FFMPEG = 'E:/VyRixcoli/_dev/node_modules/ffmpeg-static/ffmpeg.exe';
const VIDEOS = 'E:/VyRixcoli/_dev/captures/videos';
const SORTIE_IMAGES = 'E:/VyRixcoli/_dev/captures/images-video';

console.log('\n=== VERIFICATION DES MP4 ===\n');

fs.rmSync(SORTIE_IMAGES, { recursive: true, force: true });
fs.mkdirSync(SORTIE_IMAGES, { recursive: true });

/* Les videos uniques ne sont pas des chapitres : on les laisse de
   cote pour ne pas compter deux fois les memes secondes. */
const aVerifier = fs.readdirSync(VIDEOS)
    .filter(x => x.endsWith('.mp4') && !x.startsWith('vyrixcoli'))
    .sort();

let pb = 0, totalSecondes = 0;

for (const f of aVerifier) {
    const chemin = path.join(VIDEOS, f);

    /* ffmpeg ecrit sa description sur la sortie d'erreur et sort en
       erreur quand le fichier n'existe pas : on s'en sert. */
    let infos = '';
    try {
        execFileSync(FFMPEG, ['-hide_banner', '-i', chemin], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
        infos = String(e.stderr || '');
    }

    const duree = infos.match(/Duration: (\d+):(\d+):([\d.]+)/);
    const codec = infos.match(/Video: (\w+)/);
    const dims = infos.match(/(\d{2,4})x(\d{2,4})/);
    const pix = infos.match(/yuv(\w+)/);

    const secondes = duree ? (+duree[1] * 3600 + +duree[2] * 60 + parseFloat(duree[3])) : 0;
    totalSecondes += secondes;

    /* La taille attendue depend du format : le telephone est filme en
       390 x 844, l'ordinateur en 1440 x 900. Verifier toujours 390
       faisait passer les videos PC pour erronees. */
    const attendu = f.startsWith('pc-') ? ['1440', '900'] : ['390', '844'];

    const bon = codec && codec[1] === 'h264' &&
        dims && dims[1] === attendu[0] && dims[2] === attendu[1] &&
        pix && pix[1] === '420p';
    if (!bon) pb++;

    const ko = Math.round(fs.statSync(chemin).size / 1024);
    console.log('  ' + f.padEnd(30) + secondes.toFixed(1).padStart(6) + ' s   ' +
        String(ko).padStart(5) + ' Ko   ' + (codec ? codec[1] : '?') + ' ' +
        (dims ? dims[1] + 'x' + dims[2] : '?') + ' yuv' + (pix ? pix[1] : '?') +
        '   ' + (bon ? 'OK' : '<<< PROBLEME'));

    /* Une image au milieu, pour voir de ses yeux ce qu'il y a dedans. */
    try {
        execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y',
            '-ss', String(Math.floor(secondes / 2)), '-i', chemin,
            '-frames:v', '1', path.join(SORTIE_IMAGES, path.basename(f, '.mp4') + '.png')],
            { stdio: 'pipe' });
    } catch (e) { /* une image en moins n'invalide pas la video */ }
}

console.log('\n  ' + pb + ' probleme(s), ' + totalSecondes.toFixed(0) + ' secondes au total');
console.log('  images de controle : _dev/captures/images-video/');
process.exit(pb === 0 ? 0 : 1);
