/* Dimensions reelles des images, et ce que le site en fait.

   hero.jpg pese 154 Ko et n'est pas compressible (c'est du JPEG).
   Si elle est affichee a 390 px de large sur un telephone, envoyer
   une image de plusieurs milliers de pixels de large fait perdre
   des secondes pour rien. */

const fs = require('node:fs');

function dimensionsJpeg(chemin) {
    const b = fs.readFileSync(chemin);
    let i = 2;
    while (i < b.length) {
        if (b[i] !== 0xFF) { i++; continue; }
        const marqueur = b[i + 1];
        /* SOF0 a SOF15, sauf les marqueurs non cadres. */
        if (marqueur >= 0xC0 && marqueur <= 0xCF && marqueur !== 0xC4 && marqueur !== 0xC8 && marqueur !== 0xCC) {
            return { hauteur: b.readUInt16BE(i + 5), largeur: b.readUInt16BE(i + 7) };
        }
        const longueur = b.readUInt16BE(i + 2);
        i += 2 + longueur;
    }
    return null;
}

console.log('\n=== IMAGES ===\n');
for (const f of ['images/hero.jpg', 'images/fret-aerien-soleil.jpg']) {
    const d = dimensionsJpeg('E:/VyRixcoli/' + f);
    const ko = Math.round(fs.statSync('E:/VyRixcoli/' + f).size / 1024);
    if (!d) { console.log('  ' + f + ' : dimensions illisibles'); continue; }
    const megapixels = (d.largeur * d.hauteur) / 1e6;
    console.log('  ' + f);
    console.log('    ' + d.largeur + ' x ' + d.hauteur + '  (' + megapixels.toFixed(1) + ' MP)   ' + ko + ' Ko');
    console.log('    sur un telephone de 390 px de large, elle est reduite de ' +
        Math.round((d.largeur / 390) * 100) / 100 + ' fois');
}

console.log('\n=== UTILISATION DANS LE CSS ===\n');
const css = fs.readFileSync('E:/VyRixcoli/css/style.css', 'utf8');
const lignes = css.split('\n');
lignes.forEach((l, i) => {
    if (/url\(['"]?[^)]*\.(jpg|jpeg|png|webp|svg)/i.test(l)) {
        console.log('  L' + (i + 1) + ': ' + l.trim());
    }
});

console.log('\n=== UTILISATION DANS LES PAGES ===\n');
const html = fs.readFileSync('E:/VyRixcoli/index.html', 'utf8');
html.split('\n').forEach((l, i) => {
    if (/<img[^>]*>/i.test(l) || /background-image/i.test(l)) {
        console.log('  index.html L' + (i + 1) + ': ' + l.trim().slice(0, 110));
    }
});
