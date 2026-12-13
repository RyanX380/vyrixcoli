/* Extrait des images des videos pour verifier ce qu'elles montrent.

   L'appel se fait par execFileSync et non depuis un shell : PowerShell
   decoupe les arguments contenant « = », et le filtre fps=1/4 se
   retrouvait mutile. */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FFMPEG = process.env.LOCALAPPDATA + '\\ms-playwright\\ffmpeg-1013\\ffmpeg-win64.exe';
const VIDEOS = 'E:/VyRixcoli/_dev/captures/videos';
const SORTIE = 'E:/VyRixcoli/_dev/captures/images-video';

if (!fs.existsSync(FFMPEG)) {
    console.log('  ffmpeg introuvable : ' + FFMPEG);
    process.exit(1);
}

fs.rmSync(SORTIE, { recursive: true, force: true });
fs.mkdirSync(SORTIE, { recursive: true });

for (const f of fs.readdirSync(VIDEOS).filter(x => x.endsWith('.webm'))) {
    const sortie = path.join(SORTIE, path.basename(f, '.webm') + '-%d.png');
    try {
        execFileSync(FFMPEG, [
            '-hide_banner', '-loglevel', 'error',
            '-i', path.join(VIDEOS, f),
            '-vf', 'fps=1/3.5',
            '-frames:v', '3',
            sortie
        ], { stdio: 'pipe' });
    } catch (e) {
        console.log('  ' + f + ' : echec — ' + String(e.message).split('\n')[0]);
        continue;
    }
    const produits = fs.readdirSync(SORTIE).filter(x => x.startsWith(path.basename(f, '.webm') + '-'));
    console.log('  ' + f.padEnd(26) + produits.length + ' image(s) extraite(s)');
}

console.log('\n  dossier : _dev/captures/images-video/');
