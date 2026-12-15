/* ============================================================
   VyRixcoli - saisons.js
   Décorations saisonnières : Noël, Nouvel An, Ramadan, Pâques.

   ⚠️ NON CHARGÉ par les pages pour l'instant. Pour l'activer plus
   tard, ajouter dans chaque page, avant </body> :

       <link rel="stylesheet" href="../css/saisons.css">
       <script src="../js/saisons.js" defer></script>

   (adapter ../ selon la racine de la page).

   Le module choisit la période à la date du jour. Pour tester hors
   saison, appeler Saisons.activer('noel') dans la console.

   Respecte l'utilisateur :
   - « animations réduites » dans le système : décor statique, aucune
     animation ;
   - localStorage 'vyr-saisons' = 'non' : plus aucune décoration ;
   - <html data-saisons="non"> : plus aucune décoration.
   ============================================================ */

window.Saisons = (function () {
    'use strict';

    const CLE = 'vyr-saisons';
    const CONTENEUR_ID = 'saisons-decor';

    /* ============================================================
       PÉRIODES
       ============================================================ */

    /* Ramadan : début estimé (calendrier lunaire, à ±1 jour près).
       Utilisé seulement pour le décor, pas pour une décision métier. */
    /* La période inclut l'Aïd el-Fitr (dernier jour). Dates confirmées
       par le calcul astronomique, elles peuvent varier d'un jour. */
    const RAMADAN = {
        2026: ['2026-02-18', '2026-03-20'],
        2027: ['2027-02-08', '2027-03-10'],
        2028: ['2028-01-28', '2028-02-27'],
        2029: ['2029-01-16', '2029-02-15'],
        2030: ['2030-01-06', '2030-02-05']
    };

    function iso(annee, mois, jour) {
        return annee + '-' + String(mois).padStart(2, '0') + '-' + String(jour).padStart(2, '0');
    }

    function aujourdhui() {
        const d = new Date();
        return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }

    /* Dimanche de Pâques (algorithme de Meeus/Jones/Butcher). */
    function paques(annee) {
        const a = annee % 19;
        const b = Math.floor(annee / 100);
        const c = annee % 100;
        const d = Math.floor(b / 4);
        const e = b % 4;
        const f = Math.floor((b + 8) / 25);
        const g = Math.floor((b - f + 1) / 3);
        const h = (19 * a + b - d - g + 15) % 30;
        const i = Math.floor(c / 4);
        const k = c % 4;
        const l = (32 + 2 * e + 2 * i - h - k) % 7;
        const m = Math.floor((a + 11 * h + 22 * l) / 451);
        const mois = Math.floor((h + l - 7 * m + 114) / 31);
        const jour = ((h + l - 7 * m + 114) % 31) + 1;
        const date = new Date(Date.UTC(annee, mois - 1, jour));
        return date;
    }

    function ajouterJours(date, n) {
        const d = new Date(date.getTime());
        d.setUTCDate(d.getUTCDate() + n);
        return d;
    }

    function isoDeDate(d) {
        return d.toISOString().slice(0, 10);
    }

    /* Renvoie { id, nom } ou null hors période. */
    function periodeDuJour(jour) {
        const j = jour || aujourdhui();
        const annee = Number(j.slice(0, 4));
        const moisJour = j.slice(5);

        /* Noël : tout décembre jusqu'au 25. */
        if (moisJour >= '12-01' && moisJour <= '12-25') {
            return { id: 'noel', nom: 'Noël' };
        }
        /* Nouvel An : du 26 décembre au 5 janvier. */
        if (moisJour >= '12-26' || moisJour <= '01-05') {
            return { id: 'nouvel-an', nom: 'Nouvel An' };
        }
        /* Ramadan. */
        for (const an of [annee, annee - 1]) {
            const plage = RAMADAN[an];
            if (plage && j >= plage[0] && j <= plage[1]) {
                return { id: 'ramadan', nom: 'Ramadan' };
            }
        }
        /* Pâques : du dimanche de Pâques - 5 jours à + 5 jours. */
        for (const an of [annee, annee - 1]) {
            const dimanche = paques(an);
            if (j >= isoDeDate(ajouterJours(dimanche, -5)) &&
                j <= isoDeDate(ajouterJours(dimanche, 5))) {
                return { id: 'paques', nom: 'Pâques' };
            }
        }
        return null;
    }

    /* ============================================================
       ÉTAT
       ============================================================ */

    let saison = null;      // { id, nom }
    let canvas = null;
    let ctx = null;
    let particules = [];
    let animation = null;
    let W = 0, H = 0, DPR = 1;
    let last = 0;
    let enPause = false;
    let reduit = false;
    let conteneur = null;

    function estRefuse() {
        if (localStorage.getItem(CLE) === 'non') return true;
        if (document.documentElement.getAttribute('data-saisons') === 'non') return true;
        return false;
    }

    /* ============================================================
       DESSIN DES PARTICULES
       ============================================================ */

    const COULEURS_FETE = ['#FF7A1A', '#00B4D8', '#D4AF37', '#E63946', '#2A9D8F', '#F4A261'];
    const COULEURS_PAQUES = ['#F9C6D3', '#C8E6C9', '#FDE2A7', '#D7C3F1', '#B7E3E8'];

    function nouvelleParticule() {
        const type = saison.id;
        const p = {
            x: Math.random() * W,
            y: Math.random() * H - H,
            vx: (Math.random() - 0.5) * 0.4,
            vy: 0.3 + Math.random() * 0.9,
            taille: 1 + Math.random() * 2,
            rotation: Math.random() * Math.PI * 2,
            vitesseRotation: (Math.random() - 0.5) * 0.05,
            phase: Math.random() * Math.PI * 2,
            couleur: '#ffffff'
        };

        if (type === 'noel') {
            p.taille = 1 + Math.random() * 2.2;
            p.vy = 0.25 + Math.random() * 0.8;
        } else if (type === 'nouvel-an') {
            p.couleur = COULEURS_FETE[Math.floor(Math.random() * COULEURS_FETE.length)];
            p.taille = 2 + Math.random() * 3;
            p.vy = 0.6 + Math.random() * 1.4;
        } else if (type === 'ramadan') {
            p.couleur = Math.random() < 0.8 ? '#D4AF37' : '#FFF3C4';
            p.taille = 1 + Math.random() * 2;
            p.vy = 0.15 + Math.random() * 0.4;
        } else if (type === 'paques') {
            p.couleur = COULEURS_PAQUES[Math.floor(Math.random() * COULEURS_PAQUES.length)];
            p.taille = 3 + Math.random() * 4;
            p.vy = 0.3 + Math.random() * 0.6;
        }
        return p;
    }

    function dessiner(p) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.globalAlpha = 0.85;

        if (saison.id === 'noel') {
            /* Flocon à six branches plutôt qu'un simple point. */
            ctx.strokeStyle = 'rgba(255, 255, 255, .9)';
            ctx.lineWidth = Math.max(0.6, p.taille / 3);
            ctx.lineCap = 'round';
            const rayon = p.taille * 2.2;
            ctx.beginPath();
            for (let i = 0; i < 3; i++) {
                const angle = i * Math.PI / 3 + p.rotation;
                const dx = Math.cos(angle) * rayon;
                const dy = Math.sin(angle) * rayon;
                ctx.moveTo(-dx, -dy);
                ctx.lineTo(dx, dy);
            }
            ctx.stroke();
        } else if (saison.id === 'nouvel-an') {
            ctx.rotate(p.rotation);
            ctx.fillStyle = p.couleur;
            ctx.fillRect(-p.taille / 2, -p.taille / 4, p.taille, p.taille / 2);
        } else if (saison.id === 'ramadan') {
            /* Étoile à quatre branches. */
            ctx.fillStyle = p.couleur;
            ctx.beginPath();
            const t = p.taille * 2;
            ctx.moveTo(0, -t);
            ctx.quadraticCurveTo(0, 0, t, 0);
            ctx.quadraticCurveTo(0, 0, 0, t);
            ctx.quadraticCurveTo(0, 0, -t, 0);
            ctx.quadraticCurveTo(0, 0, 0, -t);
            ctx.fill();
        } else if (saison.id === 'paques') {
            ctx.rotate(p.rotation * 0.3);
            ctx.fillStyle = p.couleur;
            ctx.beginPath();
            ctx.ellipse(0, 0, p.taille * 0.72, p.taille, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    /* ============================================================
       BOUCLE
       ============================================================ */

    function frame(t) {
        if (!ctx) return;
        const dt = last ? Math.min(50, t - last) : 16;
        last = t;

        ctx.clearRect(0, 0, W, H);
        for (let i = 0; i < particules.length; i++) {
            const p = particules[i];
            p.phase += 0.01;
            p.x += p.vx + Math.sin(p.phase) * 0.2;
            p.y += p.vy * (dt / 16);
            p.rotation += p.vitesseRotation;
            if (p.y > H + 20 || p.x < -20 || p.x > W + 20) {
                particules[i] = nouvelleParticule();
                particules[i].y = -10;
            }
            dessiner(p);
        }
        animation = requestAnimationFrame(frame);
    }

    function demarrer() {
        if (animation || reduit || !ctx) return;
        last = 0;
        animation = requestAnimationFrame(frame);
    }

    function arreter() {
        if (animation) cancelAnimationFrame(animation);
        animation = null;
    }

    function redimensionner() {
        if (!canvas) return;
        DPR = Math.min(2, window.devicePixelRatio || 1);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx = canvas.getContext('2d');
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

        const nombre = Math.min(90, Math.max(24, Math.round(W / 16)));
        particules = [];
        for (let i = 0; i < nombre; i++) {
            const p = nouvelleParticule();
            p.y = Math.random() * H;
            particules.push(p);
        }
    }

    /* ============================================================
       ORNEMENTS (rendus en CSS)
       ============================================================ */

    function creerOrnements() {
        if (!conteneur) return;
        const html = [];

        if (saison.id === 'noel' || saison.id === 'nouvel-an') {
            html.push('<div class="saison-ornement saison-guirlande" aria-hidden="true">');
            for (let i = 0; i < 28; i++) {
                html.push('<span style="--i:' + i + '"></span>');
            }
            html.push('</div>');
        }
        if (saison.id === 'ramadan') {
            html.push('<div class="saison-ornement saison-lune" aria-hidden="true"></div>');
            html.push('<div class="saison-ornement saison-lanterne" aria-hidden="true"></div>');
        }
        if (saison.id === 'paques') {
            html.push('<div class="saison-ornement saison-oeufs" aria-hidden="true">' +
                '<span></span><span></span><span></span></div>');
        }

        if (html.length) {
            const orn = document.createElement('div');
            orn.innerHTML = html.join('');
            while (orn.firstChild) conteneur.appendChild(orn.firstChild);
        }
    }

    /* ============================================================
       API
       ============================================================ */

    function desactiver() {
        arreter();
        retirerLogo();
        document.documentElement.classList.remove(
            'saison-noel', 'saison-nouvel-an', 'saison-ramadan', 'saison-paques');
        if (conteneur && conteneur.parentNode) conteneur.parentNode.removeChild(conteneur);
        conteneur = null;
        canvas = null;
        ctx = null;
        saison = null;
    }

    /* Titres saisonniers de l'accueil (accordés avec les services). */
    const TITRES = {
        noel: ['Pour un Noël formidable :', 'des démarches douanières simples, depuis chez vous'],
        'nouvel-an': ['Pour 2027,', 'vos colis se préparent depuis chez vous'],
        ramadan: ['Un Ramadan de partage,', 'des démarches simplifiées'],
        paques: ['Pâques :', 'vos colis en toute sérénité']
    };

    function appliquerTitre() {
        const h1 = document.querySelector('.hero h1');
        if (!h1 || !saison || !TITRES[saison.id]) return;
        const titre = TITRES[saison.id];
        h1.textContent = '';
        h1.appendChild(document.createTextNode(titre[0] + ' '));
        h1.appendChild(document.createElement('br'));
        const accent = document.createElement('span');
        accent.className = 'hero-accent';
        accent.textContent = titre[1];
        h1.appendChild(accent);
    }

    /* Logos saisonniers : même forme que l'original, couleurs de la
       fête (images/saisons/logos/). */
    const LOGOS = {
        noel: 'logo-noel.svg',
        'nouvel-an': 'logo-nouvel-an.svg',
        ramadan: 'logo-ramadan.svg',
        paques: 'logo-paques.svg'
    };

    function appliquerLogo() {
        if (!saison || !LOGOS[saison.id]) return;
        const prefixe = location.pathname.indexOf('/pages/') >= 0 ? '../' : '';
        document.querySelectorAll('.main-nav .logo img').forEach(function (img) {
            if (!img.dataset.logoOrigine) {
                img.dataset.logoOrigine = img.getAttribute('src') || '';
            }
            img.src = prefixe + 'images/saisons/logos/' + LOGOS[saison.id];
        });
    }

    function retirerLogo() {
        document.querySelectorAll('.main-nav .logo img').forEach(function (img) {
            if (img.dataset.logoOrigine) {
                img.src = img.dataset.logoOrigine;
                delete img.dataset.logoOrigine;
            }
        });
    }

    function appliquer(p) {
        saison = p;
        document.documentElement.classList.add('saison-' + p.id);

        conteneur = document.createElement('div');
        conteneur.id = CONTENEUR_ID;
        conteneur.setAttribute('aria-hidden', 'true');
        document.body.appendChild(conteneur);

        creerOrnements();
        appliquerTitre();
        appliquerLogo();

        if (!reduit) {
            canvas = document.createElement('canvas');
            conteneur.appendChild(canvas);
            redimensionner();
            demarrer();
        }
    }

    /* Choix envoyé par le serveur (administration) : 'auto', une saison
       forcée, ou 'aucune'. Sans réglage, on revient au calendrier. */
    function choixServeur() {
        const s = window.__VYR_SAISON__;
        if (!s) return { auto: true };
        if (s.desactivee) return { aucune: true };
        if (s.forcee) return { forcee: s.forcee };
        return { auto: true };
    }

    function activer(idForce) {
        if (estRefuse()) return false;
        desactiver();
        const reglage = choixServeur();
        if (reglage.aucune) return false;
        const id = idForce || reglage.forcee || null;
        const p = id ? { id: id, nom: id } : periodeDuJour();
        if (!p) return false;
        appliquer(p);
        return true;
    }

    function init() {
        reduit = !!(window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (!activer()) return;

        let minuterieResize = null;
        window.addEventListener('resize', function () {
            clearTimeout(minuterieResize);
            minuterieResize = setTimeout(redimensionner, 200);
        });
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) arreter();
            else if (!enPause) demarrer();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        activer: activer,
        desactiver: desactiver,
        periodeDuJour: periodeDuJour,
        periodeCourante: function () { return saison; },
        paques: paques
    };
})();
