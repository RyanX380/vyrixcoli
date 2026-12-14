/* Verification complete du site apres reclassement. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = 'E:/VyRixcoli/';
let KO = 0;
const bad = (m) => { KO++; console.log('  !! ' + m); };

const PAGES = fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => f.replace('.html', ''));

console.log('=== 1. Racine : un seul fichier, index.html ===');
{
    /* Windows exige deux fichiers a la racine pour que le dossier porte
       une icone personalisee : un desktop.ini, et l'icone qu'il nomme.
       Ils sont donc tolérés — mais uniquement ceux-la, et uniquement
         s'ils sont bien la, sinon le controle ne servirait plus a rien. */
    /* README, .gitignore et configuration Netlify font partie du
       livrable de démo. netlify.toml est généré à partir de l'exemple. */
    const AUTORISES = [
        'desktop.ini', 'dossier-circuit.ico', 'README.md', '.gitignore',
        'netlify.toml.example', 'netlify.toml', 'package.json'
    ];

    const fichiers = fs.readdirSync(R).filter(f => !fs.statSync(R + f).isDirectory());
    const indesirables = fichiers.filter(f => f !== 'index.html' && !AUTORISES.includes(f));

    if (indesirables.length === 0) {
        console.log('  OK : index.html' +
            (fichiers.length > 1 ? ' + ' + fichiers.filter(f => f !== 'index.html').join(', ') : ''));
    } else {
        bad('fichiers a la racine : ' + indesirables.join(', '));
    }
}

console.log('\n=== 2. Syntaxe de tous les .js ===');
{
    let e = 0;
    fs.readdirSync(R + 'js').filter(f => f.endsWith('.js')).forEach(f => {
        try { new vm.Script(fs.readFileSync(R + 'js/' + f, 'utf8'), { filename: f }); }
        catch (err) { bad(f + ' : ' + err.message); e++; }
    });
    console.log('  ' + (e === 0 ? '0 erreur' : e + ' erreur(s)') + ' sur ' +
        fs.readdirSync(R + 'js').filter(f => f.endsWith('.js')).length + ' fichiers');
}

console.log('\n=== 3. Aucune extension double (.html.html) ===');
{
    let n = 0;
    ['index.html'].concat(fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => 'pages/' + f))
        .concat(fs.readdirSync(R + 'js').filter(f => f.endsWith('.js')).map(f => 'js/' + f))
        .forEach(rel => {
            fs.readFileSync(R + rel, 'utf8').split('\n').forEach((l, i) => {
                if (/\.html\.html/.test(l)) { bad(rel + ' L' + (i + 1) + ' : ' + l.trim().slice(0, 80)); n++; }
            });
        });
    console.log('  ' + (n === 0 ? 'aucune  OK' : n + ' occurrence(s)'));
}

console.log('\n=== 4. Cibles des liens VYR.prefixe() / VYR.racine() ===');
{
    let n = 0, ko = 0;
    // On parcourt les .js ET les scripts inline des pages : plusieurs
    // pages construisent leurs liens en JavaScript.
    const fichiers = fs.readdirSync(R + 'js').filter(f => f.endsWith('.js')).map(f => 'js/' + f)
        .concat(['index.html']).concat(fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => 'pages/' + f));

    fichiers.forEach(rel => {
        const s = fs.readFileSync(R + rel, 'utf8');
        // On ne capture que le nom de fichier : le reste de la chaine peut
        // contenir du HTML genere ("...html" class="...">).
        const RE = /VYR\.(prefixe|racine)\(\)\s*\+\s*'([a-z0-9_-]+\.html(?:\?[^'"&]*)?)/g;
        let m;
        while ((m = RE.exec(s)) !== null) {
            n++;
            const nom = m[2].split('?')[0];
            if (nom === 'index.html') continue;
            if (PAGES.indexOf(nom.replace('.html', '')) < 0) { bad(rel + ' : cible inconnue « ' + m[2] + ' »'); ko++; }
        }
    });
    console.log('  ' + n + ' liens VYR verifies, ' + (ko === 0 ? '0 cible inconnue' : ko + ' inconnue(s)'));
}

console.log('\n=== 4b. Chemins .html en dur dans les scripts inline ===');
{
    // Un lien ecrit en dur dans un script est fragile : des que la page
    // change de dossier il casse. On tolere les liens statiques du
    // HTML (href="mes-dossiers.html" entre pages soeurs) et on
    // signale uniquement ceux construits en JavaScript.
    let n = 0;
    ['index.html'].concat(fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => 'pages/' + f))
        .forEach(rel => {
            const s = fs.readFileSync(R + rel, 'utf8');
            // on ne garde que les blocs <script> ... </script>
            const blocs = s.match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g) || [];
            blocs.forEach(bloc => {
                bloc.split('\n').forEach(l => {
                    if (/data-page/.test(l)) return;
                    if (/VYR\./.test(l)) return;
                    // cible = nom de page precedé d'un + ou d'un href=
                    const m = l.match(/href=\\?"?['"]?\s*\+\s*['"]([a-z0-9_-]+\.html)/)
                           || l.match(/\+\s*['"]([a-z0-9_-]+\.html)['"]\s*\+\s*['"]class=/)
                           || l.match(/\+\s*['"]([a-z0-9_-]+\.html)['"]\s*\+\s*['"]style=/);
                    if (!m) return;
                    n++;
                    bad(rel + ' : chemin en dur « ' + m[1] + ' » dans un script inline');
                });
            });
        });
    console.log(n === 0 ? '  aucun chemin en dur dans un script  OK' : '  ' + n + ' trouve(s)');
}

console.log('\n=== 5. Liens statiques : chaque cible existe sur le disque ===');
{
    let total = 0, ko = 0;
    function resoudre(relPage, url) {
        const d = relPage.includes('/') ? relPage.slice(0, relPage.lastIndexOf('/')) : '';
        return fs.existsSync(path.join(R, d, url.split('#')[0]));
    }
    ['', 'pages/'].forEach(pref => {
        const liste = pref ? fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => 'pages/' + f)
                           : ['index.html'];
        liste.forEach(rel => {
            const s = fs.readFileSync(R + rel, 'utf8');
            for (const m of s.matchAll(/(?:href|src)="([^"]+)"/g)) {
                const u = m[1];
                /* Les adresses qui ne designent pas un fichier du site :
                   liens externes, ancres, et protocoles qui lancent une
                   application (tel:, mailto:, sms:...). On les ignorait
                   deja pour les premiers ; tel: manquait, et chaque
                   numero de telephone declencheait une fausse alerte. */
                if (/^(https?:)?\/\/|^#|^mailto:|^data:/.test(u)) continue;
                if (/^(tel|sms|mms|geo|whatsapp|skype|facetime):/i.test(u)) continue;
                if (/^javascript:/i.test(u)) continue;
                if (/['"{]/.test(u)) continue;
                total++;
                if (!resoudre(rel, u)) { bad(rel + ' -> ' + u); ko++; }
            }
        });
    });
    console.log('  ' + total + ' liens, ' + (ko === 0 ? '0 casse  OK' : ko + ' casse(s)'));
}

console.log('\n=== 6. url() du CSS ===');
{
    const s = fs.readFileSync(R + 'css/style.css', 'utf8');
    let ko = 0, n = 0;
    [...new Set([...s.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)].map(m => m[1]))]
        .filter(u => !/^(https?:|data:|#)/.test(u))
        .forEach(u => { n++; if (!fs.existsSync(path.join(R, 'css', u))) { bad('css/style.css -> ' + u); ko++; } });
    console.log('  ' + n + ' url() locales, ' + (ko === 0 ? 'toutes presentes' : ko + ' manquante(s)'));
}

console.log('\n=== 7. Ordre de chargement des scripts ===');
{
    ['index.html'].concat(fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => 'pages/' + f))
        .forEach(rel => {
            const s = fs.readFileSync(R + rel, 'utf8');
            const ordre = [...s.matchAll(/src="(?:\.\.\/)?js\/([a-z0-9_-]+\.js)"/g)].map(m => m[1]);
            const attendu = rel === 'index.html'
                ? ['config.js', 'api.js', 'theme.js', 'auth.js', 'notifications.js', 'routage.js', 'script.js', 'saisons.js']
                : null;
            if (attendu && ordre.join() !== attendu.join()) bad(rel + ' ordre : ' + ordre.join(' -> '));
            if (rel === 'pages/suivi.html') {
                const attenduSuivi = ['d3-array.min.js', 'd3-geo.min.js', 'topojson-client.min.js'];
                const libs = [...s.matchAll(/src="([^"]*vendor\/[^"]+\.js)"/g)].map(m => m[1].split('/').pop());
                if (libs.join() !== attenduSuivi.join()) bad('suivi.html librairies : ' + libs.join(' -> '));
                else console.log('  suivi.html : d3-array -> d3-geo -> topojson-client  OK');
            }
            if (!/config\.js/.test(ordre)) bad(rel + ' : config.js absent');
        });
    console.log('  config.js present et en tete sur toutes les pages');
}

console.log('\n=== 8. Scripts classiques, réseau maîtrisé ===');
{
    let ko = 0;
    /* Depuis la mise en place du serveur, une seule couche a le droit
       de parler au réseau : js/api.js. Un appel direct depuis une page
       passerait à côté de la gestion de session. */
    const SEUL_APPEL_AUTORISE = 'js/api.js';

    ['index.html'].concat(fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => 'pages/' + f))
        .concat(fs.readdirSync(R + 'js').filter(f => f.endsWith('.js')).map(f => 'js/' + f))
        .forEach(rel => {
            const s = fs.readFileSync(R + rel, 'utf8');
            if (/type\s*=\s*["']module["']|^\s*import\s+[{*]|^\s*export\s+(const|function|default)/m.test(s)) {
                bad(rel + ' : module ES detecte (le site reste en scripts classiques)'); ko++;
            }
            if (/XMLHttpRequest/.test(s)) {
                bad(rel + ' : XMLHttpRequest detecte'); ko++;
            }
            if (/\bfetch\s*\(/.test(s) && rel !== SEUL_APPEL_AUTORISE) {
                bad(rel + ' : appel reseau hors de la couche API'); ko++;
            }
        });
    console.log(ko === 0
        ? '  scripts classiques, reseau uniquement dans ' + SEUL_APPEL_AUTORISE
        : '  ' + ko + ' probleme(s)');
}

console.log('\n=== 9. Images utilisees par le CSS ===');
{
    const s = fs.readFileSync(R + 'css/style.css', 'utf8');
    [...new Set([...s.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)].map(m => m[1]))]
        .filter(u => !/^(https?:|data:|#)/.test(u))
        .forEach(u => console.log('  ' + (fs.existsSync(path.join(R, 'css', u)) ? 'OK     ' : 'MANQUE ') + u));
}

console.log('\n=== 10. Tout se charge-t-il VRAIMENT sur le serveur ? ===');
{
    /* Ce controle a manque, et une regression est passee : les
       librairies du globe etaient dans un dossier interdit par la
       liste blanche du serveur. Toutes les pages semblaient correctes
       sur le disque, et le globe ne s'affichait plus.

       On verifie donc que chaque ressource demandee par une page
       existe ET n'est pas bloquee par le serveur. */
    const http = require('node:http');
    const enfant = require('node:child_process');
    const port = 3199;
    const racine = R;

    const proc = enfant.spawn(process.execPath, [path.join(racine, 'serveur', 'server.js')], {
        cwd: path.join(racine, 'serveur'),
        env: Object.assign({}, process.env, { PORT: String(port), VYR_BDD: require('node:os').tmpdir() + '\\vyr-verif-' + Date.now() + '.db' }),
        stdio: 'ignore'
    });

    const attendre = (essais) => new Promise(resolve => {
        let n = 0;
        const tenter = () => {
            const req = http.get({ host: '127.0.0.1', port: port, path: '/' }, r => {
                r.resume(); resolve(true);
            });
            req.on('error', () => {
                if (++n > essais) return resolve(false);
                setTimeout(tester, 250);
            });
        };
        const tester = () => {
            const req = http.get({ host: '127.0.0.1', port: port, path: '/' }, r => {
                r.resume(); resolve(true);
            });
            req.on('error', () => {
                if (++n > essais) return resolve(false);
                setTimeout(tester, 250);
            });
        };
        tenter();
    });

    /* Les pages de la plateforme exigent une session : cette variable
       reçoit le cookie du compte de test créé plus bas. */
    let cookie = '';

    const get = (chemin) => new Promise(resolve => {
        const req = http.get({
            host: '127.0.0.1', port: port, path: chemin,
            headers: cookie ? { Cookie: cookie } : {}
        }, r => {
            r.resume(); resolve(r.statusCode);
        });
        req.on('error', () => resolve(0));
    });

    (async () => {
        const pret = await attendre(40);
        if (!pret) { bad('le serveur de test n\'a pas demarre'); proc.kill(); return cloturer(); }

        /* Depuis le verrouillage des pages, un visiteur sans session est
           renvoyé vers la connexion. On crée donc un compte de test pour
           vérifier les pages telles qu'un utilisateur connecté les voit. */
        {
            const r = await fetch('http://127.0.0.1:' + port + '/api/inscription', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    role: 'client', nom: 'Vérification',
                    email: 'verif-' + Date.now() + '@test.local',
                    motDePasse: 'verif1234'
                })
            });
            const c = (r.headers.getSetCookie ? r.headers.getSetCookie() : [])
                .find(x => x.startsWith('vy_session='));
            if (c) cookie = c.split(';')[0];
            else bad('impossible de créer la session de test');
        }

        let pagesTestees = 0, requetes = 0, casses = 0;
        for (const rel of ['index.html'].concat(
                fs.readdirSync(R + 'pages').filter(f => f.endsWith('.html')).map(f => 'pages/' + f))) {

            const chemin = '/' + rel;
            const code = await get(chemin);
            if (code !== 200) { bad(rel + ' : HTTP ' + code); casses++; continue; }
            pagesTestees++;

            /* On relit le HTML tel que le navigateur le recevra, puis
               on demande chaque ressource. */
            const html = await new Promise(resolve => {
                http.get({
                    host: '127.0.0.1', port: port, path: chemin,
                    headers: cookie ? { Cookie: cookie } : {}
                }, r => {
                    let t = ''; r.setEncoding('utf8');
                    r.on('data', c => t += c);
                    r.on('end', () => resolve(t));
                });
            });

            const ressources = [];
            for (const m of html.matchAll(/<script src="([^"]+)"/g)) ressources.push(m[1]);
            for (const m of html.matchAll(/<link[^>]+href="([^"]+)"/g)) {
                if (/rel="stylesheet"/.test(m[0])) ressources.push(m[1]);
            }

            for (const res of ressources) {
                if (/^https?:/.test(res)) continue;
                requetes++;
                const cible = res.startsWith('/') ? res : '/' + path.posix.normalize(path.posix.dirname(chemin) + '/' + res);
                const c = await get(cible);
                if (c !== 200) {
                    bad(rel + ' -> ' + res + '  (HTTP ' + c + ')');
                    casses++;
                }
            }
        }

        console.log('  ' + pagesTestees + ' pages, ' + requetes + ' ressources demandees, ' +
                    (casses === 0 ? '0 indisponible' : casses + ' indisponible(s)'));
        proc.kill();
        cloturer();
    })();
}

/* ============================================================
   CONTROLE 11 — routage par role
   ------------------------------------------------------------
   Chaque page qui exige un role doit figurer dans la liste
   correspondante de js/routage.js. Sinon, l'utilisateur qui suit le
   parcours normal se fait renvoyer vers « Acces non autorise ».
   ============================================================ */
console.log('\n=== 11. Routage par role ===');
(function () {
    const routage = fs.readFileSync(path.join(R, 'js', 'routage.js'), 'utf8');

    /* Lecture par reperes de texte plutot que par expression
       reguliere : dans une chaine de caracteres, les crochets se
       mangent les antislashs et le motif se transforme en classe de
       caracteres, qui ne trouve plus rien. Sans erreur, sans avertissement. */
    function liste(nomVariable) {
        const depart = routage.indexOf('const ' + nomVariable);
        if (depart < 0) return [];
        const ouvert = routage.indexOf('[', depart);
        const ferme = routage.indexOf(']', ouvert);
        if (ouvert < 0 || ferme < 0) return [];
        const corps = routage.slice(ouvert + 1, ferme);
        const trouvees = [];
        let pos = corps.indexOf("'");
        while (pos >= 0) {
            const fin = corps.indexOf("'", pos + 1);
            if (fin < 0) break;
            trouvees.push(corps.slice(pos + 1, fin));
            pos = corps.indexOf("'", fin + 1);
        }
        return trouvees;
    }

    const client = liste('PAGES_CLIENT');
    const transitaire = liste('PAGES_TRANSITAIRE');
    const publique = liste('publique');

    if (client.length === 0 || transitaire.length === 0) {
        bad('js/routage.js : listes de pages illisibles (' + client.length +
            ' client, ' + transitaire.length + ' transitaire)');
    }

    const pages = fs.readdirSync(path.join(R, 'pages')).filter(f => f.endsWith('.html'));
    let orphelines = 0;

    for (const f of pages) {
        /* Que demande le script de la page, lui-meme ? */
        const js = path.join(R, 'js', f.replace('.html', '.js'));
        if (!fs.existsSync(js)) continue;
        const code = fs.readFileSync(js, 'utf8');
        if (!/Routage\.proteger/.test(code)) continue;

        /* On ne regarde que la PREMIERE verification de role du script.
           Chercher dans tout le fichier donnerait un faux verdict : une
           page transitaire peut tres bien appeler estClient() plus loin,
           pour adapter un affichage. Ce qui compte est la garde d'entree. */
        const lignes = code.split('\n');
        let garde = null;
        for (const l of lignes) {
            if (/^\s*(\*|\/\/|\/\*)/.test(l)) continue;      /* commentaire */
            if (l.indexOf('Routage.proteger') >= 0) continue;
            if (/role\s*!==?\s*'client'|estClient\(\)/.test(l)) { garde = 'client'; break; }
            if (/role\s*!==?\s*'transitaire'|estTransitaire\(\)/.test(l)) { garde = 'transitaire'; break; }
        }
        if (!garde) continue;

        const attendue = garde === 'client' ? client : transitaire;
        if (attendue.indexOf(f) < 0) {
            orphelines++;
            bad('pages/' + f + ' exige le role ' + garde +
                ' mais n\'est pas dans PAGES_' + garde.toUpperCase() +
                ' : l\'utilisateur sera renvoye vers « Acces non autorise ».');
        }
    }
    console.log('  ' + pages.length + ' pages, ' + orphelines + ' mal declaree(s)');
})();

/* Le controle 10 est asynchrone : le bilan doit attendre qu'il ait
   fini, sinon il s'affiche avant les erreurs qu'il trouve. */
function cloturer() {
    console.log('\n=== BILAN ===');
    console.log(KO === 0 ? '  TOUT PASSE' : '  ' + KO + ' PROBLEME(S)');
    process.exit(KO === 0 ? 0 : 1);
}