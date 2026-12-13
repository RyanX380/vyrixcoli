/* Verifie que le verificateur du site detecte encore un vrai fichier
   casse. On le modifie a la main, on attend une alerte, puis on
   restaure — et on controle que la restauration a bien eu lieu.

   La premiere tentative de ce test a ete faite en PowerShell, qui
   n'avait probablement rien ecrit : on ne peut pas conclure qu'un
   verificateur est muet sans avoir verifie la panne qu'il devait voir.
*/

const fs = require('node:fs');

const FICHIER = 'E:/VyRixcoli/pages/contact.html';
const SAUVEGARDE = 'E:/VyRixcoli/_sauvegarde/contact-sabotage.html';

const BON = 'src="../images/logo-orbite-sombre.svg"';
const CASSE = 'src="../images/logo-QUI-NEXISTE.svg"';

(async () => {
    fs.mkdirSync('E:/VyRixcoli/_sauvegarde', { recursive: true });
    const original = fs.readFileSync(FICHIER, 'utf8');
    fs.writeFileSync(SAUVEGARDE, original, 'utf8');

    const occurrences = original.split(BON).length - 1;
    console.log('  occurrences du bon chemin : ' + occurrences);
    if (occurrences !== 1) {
        console.log('  ATTENTION : ancre introuvable ou multiple, sabotage impossible');
        return;
    }

    fs.writeFileSync(FICHIER, original.replace(BON, CASSE), 'utf8');

    /* Controle : la panne est-elle reellement sur le disque ? */
    const casse = fs.readFileSync(FICHIER, 'utf8');
    console.log('  sabotage ecrit sur le disque : ' + (casse.indexOf(CASSE) >= 0 ? 'oui' : 'NON'));
    console.log('  fichier casse present       : ' +
        (fs.existsSync('E:/VyRixcoli/images/logo-QUI-NEXISTE.svg') ? 'oui' : 'non, comme attendu'));

    const { execSync } = require('node:child_process');
    let sortie = '';
    try {
        sortie = execSync('node _dev/verif-site.js', { cwd: 'E:/VyRixcoli', encoding: 'utf8' });
    } catch (e) {
        sortie = (e.stdout || '') + '\n' + (e.stderr || '');
    }

    /* Restauration. */
    fs.writeFileSync(FICHIER, fs.readFileSync(SAUVEGARDE, 'utf8'), 'utf8');
    fs.unlinkSync(SAUVEGARDE);
    const restaure = fs.readFileSync(FICHIER, 'utf8');
    console.log('  restaure                   : ' +
        (restaure.indexOf(CASSE) < 0 && restaure.indexOf(BON) >= 0 ? 'oui, identique' : 'NON'));

    console.log('\n  === sortie du verificateur, section 5 (liens statiques) ===');
    const bloc = sortie.split('=== 5.')[1];
    if (bloc) console.log('=== 5.' + bloc.split('=== 6.')[0].trimEnd());

    const detecte = sortie.indexOf('QUI-NEXISTE') >= 0;
    console.log('\n  VERDICT : le verificateur ' + (detecte
        ? 'DETECTE bien un fichier casse  OK'
        : 'NE DETECTE PAS un fichier casse  <<< lacune reelle'));

    process.exit(detecte ? 0 : 1);
})();
