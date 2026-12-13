# Progression VyRixcoli — Parcours CLIENT

_Dernière mise à jour : 2026-10-11_

## État : ✅ TERMINÉ

## Globe 3D — refonte d3-geo (2026-10-11)
Remplacement de la projection orthographique écrite à la main par
d3-geo (clipAngle 90 + precision) et des terres faites main par
Natural Earth 110m.

- Sauvegarde avant refonte : `_dev/sauvegarde-avant-globe-v2/`
- Bibliothèques : `_dev/libs/d3-array.min.js`, `_dev/libs/d3-geo.min.js`,
  `_dev/libs/topojson-client.min.js` (scripts classiques, **d3-array doit
  précéder d3-geo**)
- Données : `monde-data.js` → `window.MONDE_TERRES_TOPO` (Natural Earth
  110m via world-atlas, domaine public), convertie en GeoJSON au
  chargement
- Tests : `_dev/test-globe.js` (rendu, rotation 360°, continuité, cas
  difficiles, trajet, performance), `_dev/test-globe-rotation.js`
  (non-régression de la rotation) — lancer avec `node _dev/test-globe.js`
- Détails des libs, des outils console et des sources de données :
  `_dev/LISEZ-MOI.txt`
- Outils console : `Globe._auditTour(15)`, `Globe._mesurer(200)`,
  `Globe._debug({…})`, `Globe._etat()`

Résultats : flèche max d'une corde 0,051 px (invisible), variation d'aire
max 0,23 % par image, 15/15 cas difficiles conformes, enroulement 125 terres
/ 0 trou, canvas transparent (0 `fillRect`), API Globe inchangée.

## PHASES
- Phase 0 : Audit — ✅ TERMINÉ
- Phase 1 : Sauvegarde — ✅ TERMINÉ (_sauvegarde/2026-10-10/)
- Phase 2 : Données et règles (api.js, config.js) — ✅ TERMINÉ
- Phase 3 : Pages du parcours (A, B, C, suivi demande) — ✅ TERMINÉ
- Phase 4 : Autres pages client + transitaire — ✅ TERMINÉ
- Phase 5 : Design et responsive — ✅ TERMINÉ (réutilisation du CSS existant)
- Phase 6 : Vérification automatique — ✅ TERMINÉ

## Vérification finale
- CSS: accolades équilibrées
- Pages HTML: 23
- Liens internes: 157, 0 cassé
- JS: aucune erreur de syntaxe
- Aucun appel réseau, aucun module ES
- api.js fonctions: 11/11 OK
- Expurgation getDossierPourTransitaire: OK

## Fichiers créés
- transitaires-disponibles.html + transitaires-disponibles.js
- suivi-demande.html + suivi-demande.js
- nouveau-dossier.js (remplace le script inline)
- mes-dossiers.js
- _dev/ : libs/ (d3-array, d3-geo, topojson-client, land-110m),
  test-globe.js, test-globe-rotation.js, sauvegarde-avant-globe-v2/,
  LISEZ-MOI.txt
  (tout ce qui a servi à développer le globe, hors site)

## Fichiers modifiés
- api.js : Demande, expurgation, expiration, listerDemandes, listerUtilisateurs
- config.js : DELAI_REPONSE_MINUTES, DELAI_REPONSE_MINUTES_TEST
- dossier.js : frise, demande, expurgation transitaire
- messagerie.js : blocage avant acceptation
- compte.js : adresse par défaut
- dossiers-recus.js : résumé anonyme, accepter/refuser
- nouveau-dossier.html, mes-dossiers.html : scripts externes
- globe.js : réécrit autour de d3-geo (projection, découpe, éclairage, cache Path2D)
- monde-data.js : Natural Earth 110m
- suivi.html : chargement des librairies
- style.css : .globe-canvas / .globe-wrap / .globe-canvas-holder transparents

## Parcours implémenté
1. Informations du colis (nouveau-dossier.html étape A)
2. Documents de base (nouveau-dossier.html étape B, liste selon type)
3. Transitaires disponibles (transitaires-disponibles.html?dossier=ID)
4. Demande + acceptation/refus/expiration (suivi-demande.html?id=ID)

## Statuts demande
en_attente → acceptee | refusee | expiree | annulee

---

# 2026-10-11 — Reclassement du site en dossiers + corrections de chemins

## Structure
Racine reduite au **seul** fichier `index.html`. Tout le reste est
range par type :

    index.html   css/style.css   js/ (20 scripts)   pages/ (22 pages)
    images/      data/           _dev/   _sauvegarde/

Les anciennes versions orphelines de `css/ js/ pages/` ont ete
deplacees dans `_sauvegarde/legacy/` (rien n'a ete supprime).
L'outillage de build (node_modules, package.json, tailwind.config.js)
a ete range dans `_dev/build/`.

## Chemins
- Les scripts ne doivent plus ecrire de chemin en dur. Ils utilisent
  `CONFIG.CHEMINS` (raccourci `window.VYR`) :
  `VYR.prefixe()`, `VYR.racine()`, `VYR.lien(url)`, `VYR.page(nom)`.
  Ces fonctions calculent le bon prefixe a l'execution, car les scripts
  sont charges depuis la racine ET depuis `pages/`.
- 18 redirections et 31 liens generes corriges.
- 18 occurrences `connexion.html.html` (double extension introduite
  par une premiere passe de regex) detectees dans le navigateur puis corrigees.

## Verification
- `node _dev/verif-site.js` (nouveau) : racine, syntaxe, extensions
  doubles, cibles VYR, 311 liens statiques, url() CSS, ordre des
  scripts, absence de fetch/module ES. -> TOUT PASSE
- `node _dev/test-globe.js` -> TOUT PASSE
- `node _dev/test-globe-rotation.js` -> LE GLOBE TOURNE
- Navigateur (22 pages, session connectee et deconnectee) : 0 erreur
  console, nav correcte des deux cotes, redirections de garde
  (connexion.html / acces-refuse.html) correctes.
- Globe : 12 orientations sans debordement du halo, 15/15 vues
  distinctes, canvas transparent, performance reelle V8 ~13 ms/image
  (le banc d'essai vm indiquait 66 ms, soit ~5x pessimiste).


---

# 2026-10-11 — Musique de fond

## Ajout
- `audio/the-sounds-of-the-sea-the-sound-of-the-surf.mp3` (7 min 22 s,
  8,4 Mo) deplace depuis la racine vers `audio/`.
- `js/son.js` : lecteur classique (pas de module ES), bouton fixe en bas
  a droite, hors de la barre de navigation — donc il survit aux
  reconstructions de nav par auth.js.
- `CONFIG.MUSIQUE` dans `js/config.js` : chemin, volume (0,28), fondu
  (1400 ms), boucle, pause hors onglet, demarrage au premier geste.
- `<script src="js/son.js" defer>` ajoute dans index.html et les 22 pages,
  avant `script.js`.
- Styles `.bouton-musique` en fin de `css/style.css` : position fixe,
  SVG haut-parleur, ondes animees en lecture, croix quand c'est coupe,
  `prefers-reduced-motion` respecte. Sur la page de suivi, le bouton se
  decale (26 px au lieu de 20) pour ne pas masquer le globe.

## Regle d'autoplay
Les navigateurs refusent de jouer un son avant une interaction.
La musique demarre donc au premier clic / appui, jamais au chargement.
Si l'utilisateur l'a coupee, elle ne repart pas au rechargement
(preference memorisee dans localStorage, cle `vyrixcoli_son`).

## Bugs trouves en testant
- `demarrer()` faisait `return` avant d'enregistrer l'ecouteur
  `playing` : le son jouait a volume 0, donc en silence. Corrige en
  posant l'ecouteur avant `play()`.
- `activer()` / `couper()` lisaient la preference sans jamais l'ecrire :
  le choix n'etait pas memorise. Ajout de `ecrire()`.

## Verification navigateur
- 5 etapes de persistance : premier chargement (pref=null) -> coupure
  (pref=0) -> rechargement (ne repart pas) -> rallumage (pref=1) ->
  navigation (continue).
- MP3 valide : 441,6 s, `canPlayType('audio/mpeg')` = "probably".
- Chemins corrects depuis index.html et depuis pages/*.html.
- Coexistence avec le globe sur pages/suivi.html : 0 erreur console,
  canvas toujours transparent.


---

# 2026-10-11 — Délai de paiement pour les transitaires

## Règle métier
Un transitaire inscrit **ne paie pas immédiatement** : il dispose de
`DELAI_PAIEMENT_JOURS` (30) jours pour souscrire l'abonnement. Passé ce
délai sans paiement, son compte est **suspendu** :

- il **conserve** son espace : tableau de bord, dossiers reçus en cours,
  messagerie, compte, notifications, page abonnement ;
- il **n'apparaît plus** dans la liste des transitaires proposée aux
  clients et ne reçoit plus de nouvelles demandes ;
- les pages réservées au transitaire le renvoient vers
  `abonnement.html?expire=1`.

Pendant le délai, il est traité comme un abonné : accès complet et
visible par les clients. C'est le but du délai.

## Statuts d'abonnement
`aucun` → `essai` (30 j) → `actif` (après paiement) | `suspendu`
(délai dépassé) | `expire` (abonnement arrivé à terme)

`Api.abonnementEnRegle(ab)` est le seul test à utiliser pour savoir si
le compte est en règle : il vaut vrai pour `essai` comme pour `actif`.

## Bug préexistant corrigé au passage
`_transitaireComplet()` retournait l'objet sans rien fusionner. Comme
l'inscription range les données d'activité dans `utilisateur._transitaire`
alors que tout le reste du code lit `t.societe`, `t.paysCouverts`,
`t.abonnement`… à plat, **un transitaire récemment inscrit n'avait ni
société, ni pays couverts, ni abonnement visible**. Il était donc
invisible pour les clients et considéré comme non payant dès la seconde.
La fonction fusionne désormais les deux lots, et l'abonnement est
stocké au niveau du compte — un seul endroit, sinon le délai de paiement
n'aurait jamais été lu.

## Fichiers modifiés
- js/config.js : DELAI_PAIEMENT_JOURS, RAPPEL_AVANT_ECHEANCE_JOURS
- js/api.js : ajouterJours, joursAvantEcheance, abonnementEnRegle,
  statutAbonnement (essai → suspendu, joursRestants / joursRetard),
  _transitaireComplet (vrai fusion), listerTransitaires aplatis,
  listerTransitairesCompatibles et listerTransitairesCompatiblesPourDossier
  acceptent l'essai
- js/routage.js : garde basé sur abonnementEnRegle
- js/auth.js : badge « Essai · N j » et « suspendu · N j de retard »
- js/abonnement.js : bandeau d'état, bouton « Réactiver mon compte »
- js/tableau-bord.js : alerte douce pendant l'essai, rouge si suspendu
- pages/connexion.html : l'écran de succès annonce les 30 jours offerts
- css/style.css : .alerte-info, .form-note

## Vérification navigateur
5 états simulés : jour 0, 25 j restants, 5 j, dernier jour, 10 j de
retard. Bandeaux, badge de nav et libellé du bouton corrects à chaque
étape, un seul bandeau à la fois.
Navigation : en essai, accès complet ; suspendu, les pages autorisées
passent et `profil-transitaire.html` redirige vers
`abonnement.html?expire=1`.
Après paiement : `actif`, de nouveau visible par les clients.


---

# 2026-10-11 — Backend Node.js : authentification réelle

## Décision
Le site devient un **service réel**. Il ne fonctionne donc plus en
`file://` : ouvrir `index.html` directement ne suffit plus, il faut
lancer le serveur. C'est incompatible avec des données partagées et des
mots de passe vérifiés — on ne peut pas avoir les deux.

`node serveur/server.js` puis **http://localhost:3000**

## Ce qui a été fait
1. **Serveur** (`serveur/`) : Express + SQLite via `node:sqlite`
   (module natif, aucune dépendance à compiler). Deux dépendances
   seulement : `express` et `bcryptjs`.
2. **Authentification** : inscription, connexion, déconnexion, mot de
   passe haché bcrypt (10 tours), sessions en base.
3. **Injection de session** : le serveur place l'utilisateur connecté
   dans `window.__VYR_SESSION__` avant `</head>`. C'est ce qui permet
   à `Api.utilisateurCourant()` de rester **synchrone** : aucune des
   22 pages n'a eu à être rendue asynchrone.
4. **Branchement du front** : `inscrire`, `connecter` et
   `deconnecter` passent par `fetch`. Les autres méthodes gardent
   leurs signatures, donc les 22 pages n'ont pas été touchées.

## Sécurité
- Cookie `httpOnly` + `SameSite=Lax`, jeton aléatoire de 256 bits,
  tout le reste reste en base.
- E-mail inconnu et mauvais mot de passe : même message, même temps de
  réponse — impossible d'énumérer les comptes.
- Le serveur refuse de démarrer en production sans `SECRET_SESSION`.
- `serveur/`, `node_modules/`, `_dev/`, `_sauvegarde/` ne sont pas
  accessibles en HTTP (liste blanche testée).
- Le hash n'est jamais renvoyé au client.

## Bug trouvé au branchement
Le formulaire d'inscription **transitaire** validait le mot de passe à
l'étape 3 mais ne le transmettait jamais à `Api.inscrire()`. Invisible
tant que l'inscription était locale ; devenu bloquant dès que le serveur
a exigé le mot de passe. Corrigé, `envoyerInscription()` est devenue
asynchrone.

## Tests
`node serveur/_tests/auth.js` : **34 vérifications, 0 échec** — base
jetable dans le dossier temporaire, elle ne touche jamais les vraies
données.

`node _dev/verif-site.js` : le contrôle 8 a été révisé. Il interdisait
`fetch` partout ; il autorise désormais le réseau **uniquement dans
`js/api.js`**, et refuse `XMLHttpRequest` et les modules ES partout.

## Reste à faire
Seule l'authentification est branchée. Sont encore en `localStorage` :
dossiers, documents, messagerie, notifications, favoris, avis,
paiements. Les tables correspondantes existent déjà dans `db.js`, il
reste à écrire les routes et à rendre ces méthodes asynchrones.


---

# 2026-10-11 — Dossiers sur le serveur

## Ce qui est passé côté serveur
- Table `dossiers` recalée sur la forme réelle des données : `colis`
  et `coordonnees` sont stockés en JSON plutôt qu'éclatés en colonnes,
  sinon chaque nouveau champ du formulaire imposerait une migration.
  Le front lit toujours `d.colis.type`, `d.coordonnees.ville`…
- `serveur/convertir.js` : toute la traduction base ↔ front est dans ce
  seul fichier.
- `serveur/routes/dossiers.js` : liste, création, lecture, modification,
  suppression, demandes (envoi, acceptation, refus, annulation),
  expiration automatique.

## Clé de l'isolation
Un client ne doit pas pouvoir lire le dossier d'un autre. Le contrôle
est **sur le serveur**, jamais dans le front : la fonction `dossierDe()`
vérifie l'appartenance et répond « introuvable » plutôt que « interdit »,
pour qu'on ne puisse pas deviner l'existence d'un dossier en testant des
identifiants.

## Côté front
Le serveur injecte les dossiers de l'utilisateur dans la page, comme il
fait pour la session. Conséquence : **les 36 lectures restent
synchrones et aucune des 22 pages n'a eu à être modifiée pour lire**.
Seules les écritures passent par le serveur et sont devenues asynchrones.

## Bugs trouvés en branchant
- `definirSession()` remplaçait tout l'objet `__VYR_SESSION__` et
  effaçait les dossiers injectés : le cache était vidé juste après la
  connexion.
- L'injection ne garantissait pas la présence de la clé `demandes`
  quand l'utilisateur était anonyme : la première écriture plantait.
- Deux gestionnaires appelaient une écriture asynchrone sans attendre,
  puis rechargaient la page — la requête serveur était annulée à mi-vol.
  Détecté par un contrôle automatique, pas à la lecture.

## Tests
`serveur/_tests/dossiers.js` : **43 vérifications**, dont 5 sur
l'isolation (un autre client ne peut ni lire, ni modifier, ni supprimer le
dossier ; un transitaire non désigné non plus ; sans session, accès refusé).

Testé de bout en bout dans un vrai navigateur avec deux comptes : Alice
(client) et Tara (transitaire). Création, envoi, réception, acceptation.

`serveur/_tests/auth.js` : 35 vérifications.

## Reste en localStorage
Messagerie, notifications, favoris, avis, paiements, téléversement réel
des documents (pour l'instant le fichier est décrit mais pas stocké).
Les tables correspondantes existent déjà dans `db.js`.


---

# 2026-10-11 — Documents et notifications sur le serveur

## Ce qui manquait et pourquoi c'était prioritaire
Un dossier douanier sans justificatif ne veut rien dire, et un
transitaire qui n'est pas prévenu ne le voit jamais. Ce sont les deux
trous dans la boucle métier ; le reste pouvait attendre.

## Téléversement
- `serveur/fichiers.js` : multer en stockage disque, **liste blanche**
  de types (PDF, JPEG, PNG, Word, Excel, TXT, CSV), 8 Mo maximum.
- Le nom d'origine n'est **jamais** réutilisé sur le disque : le serveur
  génère un nom. Un fichier nommé `../../config.js` n'a donc aucun effet,
  ce qui est vérifié par un test.
- Un dossier par utilisateur sur le disque, pour qu'un client ne puisse
  pas découvrir les fichiers d'un autre.
- Les pièces sont gelées dès que le dossier part chez un transitaire.

## Notifications
Écrites par le **serveur**, au moment où l'événement a lieu : nouveau
dossier reçu, acceptation, refus, annulation. Le client ne peut pas
s'écrire de notifications, et encore moins celles des autres.

Le serveur injecte les notifications dans la page comme la session, donc
la cloche de la barre de navigation fonctionne sans requête
supplémentaire.

## Bug trouvé
L'INSERT des documents passait **5 valeurs pour 6 colonnes** — le nom du
fichier n'était jamais fourni. `node:sqlite` le signale de façon
trompeuse par « NOT NULL constraint failed : documents.chemin » : on
accuse le chemin, alors que c'est le décompte qui est faux. Retrouvé en
journalant les valeurs une par une.

## Tests
`serveur/_tests/documents.js` : **37 vérifications**, dont :
- les octets arrivent intacts et le nom de téléchargement est l'original ;
- un exécutable et un fichier trop gros sont refusés ;
- un nom en `../` est accepté mais rangé hors de tout répertoire sensible ;
- Bob ne peut ni déposer dans le dossier d'Alice, ni supprimer ses
  pièces, ni télécharger les siennes ;
- le transitaire et le client sont bien prévenus aux bons moments.

Total serveur : **115 vérifications** (`npm test`).


---

# 2026-10-11 — Régression : le globe ne s'affichait plus

## Symptôme
Le globe de la page « Suivre un colis » ne s'affichait plus.

## Cause
C'est ma propre liste blanche du serveur. En interdisant `/_dev/` — pour
ne pas exposer les sauvegardes et les outils de développement — j'ai
bloqué au passage `_dev/libs/`, où vivaient d3-array, d3-geo et
topojson-client. Le globe ne pouvait plus charger sa bibliothèque de
projection : la page s'affichait, vide.

## Correction
Les trois librairies sont déplacées vers `vendor/` à la racine. Ce sont
des dépendances du site, pas des outils de développement : elles
n'avaient rien à faire dans `_dev`. Le JSON Natural Earth les a
suites (il ne sert qu'à la source de monde-data.js).

## Le vrai problème : mes tests ne le voyaient pas
Toutes les pages étaient correctes **sur le disque**. Le contrôle des
liens passait. Le test du globe passait — il charge les librairies
depuis le disque, pas par HTTP. Personne n'avait vérifié ce que le
navigateur reçoit réellement.

Ajout d'un contrôle 10 dans `_dev/verif-site.js` : il démarre un vrai
serveur, demande chaque page, relit le HTML **tel que le navigateur le
reçoit**, puis demande chaque script et chaque feuille de style.
Résultat : **23 pages, 201 ressources, 0 indisponible.**

C'est le genre de panne que seule une vérification de bout en bout
attrape. Toutes mes autres vérifications portaient sur des fichiers,
jamais sur ce qui circulait réellement.


---

# 2026-10-11 — Sécurité, avant toute mise en ligne

Le site est destiné à servir de vraies personnes. On ne met pas en ligne
une porte de connexion sans la fermer d'abord.

## Ce qui a été fait

**Limitation de débit** (`serveur/limite.js`). `/api/connexion`
acceptait autant d'essais de mots de passe que voulu : mille par
seconde, sans limite. Fenêtre glissante, deux compteurs — un par IP, un
par adresse visée.

Le seuil par IP est volontairement haut (40 par quart d'heure) : au
Sénégal et au Bénin, les opérateurs mobiles partagent massivement les
adresses IP. Un seuil bas bannirait des gens qui n'ont rien fait. Ce
qui protège vraiment, c'est le compteur par adresse : un attaquant peut
changer d'IP, pas d'e-mail.

**Changement de mot de passe** (`pages/compte.html`). Un utilisateur qui
le perdait était perdu définitivement. Maintenant il le change depuis
son compte ; toutes ses sessions tombent, y compris celle-ci.

**En-têtes de sécurité** : CSP, nosniff, anti-cadrage, referrer-policy,
HSTS en production.

**Le HTML n'est plus mis en cache.** Il porte la session : un CDN ou un
navigateur pouvait resservir la page d'une autre personne.

CSS et JS sont en `no-cache` : le navigateur doit les redemander mais
les reçoit en `304` si rien n'a changé. Un `max-age` long aurait été plus
rapide, mais après un déploiement tout le monde tournerait sur le code
d'avant pendant toute la durée du cache. Voir l'épisode de la messagerie,
où c'est exactement ce qui s'est passé.

**Un e-mail déjà inscrit ne dit plus « ce compte existe ».** Ce serait
un service d'énumération des comptes, offert.

## Deux bugs que cette étape a révélés

**La CSP cassait le site.** `script-src 'self'` interdit les scripts
inline — dont l'injection de session et les scripts internes de trois
pages. Tout continuait à s'afficher, mais plus rien ne fonctionnait.
Corré par un nonce : jeton aléatoire par réponse, déclaré dans
l'en-tête et posé sur chaque script inline. `'unsafe-inline'` aurait été
plus simple et aurait annulé la protection.

Ces deux bugs n'ont été visibles que parce que les tests passent par un
**vrai navigateur**. Aucun contrôle sur disque ne les aurait vus.

## Tests

`serveur/_tests/securite.js` : **31 vérifications**.
Total serveur : **146** (`npm test`).

# 2026-10-11 - Messagerie sur le serveur

## Ce qui est passé côté serveur

Les tables `conversations` et `messages` existaient depuis le début du
schéma, mais tout le fonctionnement restait dans le localStorage : les
messages se perdaient au changement d’appareil, et chacun gardait sa
propre version.

`serveur/routes/messagerie.js` :

- `GET  /api/messagerie`             conversations et non-lus
- `GET  /api/dossiers/:id/messages`  le fil
- `POST /api/dossiers/:id/messages`  envoi
- `POST /api/dossiers/:id/messages/lues`  marquer lu

Une conversation se crée au premier message. On ne parle pas dans le vide :
un dossier sans transitaire refuse le message, et dit pourquoi.

`serveur/conversations.js` construit la liste des conversations, utilisée
par la route ET par l’injection dans les pages. Un seul calcul, pour que
les deux ne puissent pas diverger.

## Côté front : même schéma que les dossiers

Lectures synchrones depuis le cache injecté, écritures asynchrones. Seules
`envoyerMessage` et `marquerLu` passent par le serveur.

Un balayage toutes les 6 secondes va chercher le neuf
(`Api.rafraichirMessagerie`). Sans lui, un message reçu n’arrivait qu’au
rechargement de la page — et le balayage relisait un cache que personne ne
remettait à jour.

## Cinq bugs trouvés en branchant

**Toutes les bulles étaient du mauvais côté.** `afficher()` comparait
`m.deRole` au rôle courant ; le serveur renvoie `deId`, l’identifiant de
l’auteur. La comparaison renvoyait toujours faux. Le compte des non-lus et
le préfixe « Vous : » avaient le même défaut.

**Un message envoyé ne s’affichait pas.** `envoyer()` vidait la saisie et
redessinait sans attendre la réponse du serveur. Le texte partait aussi à
la poubelle si le serveur refusait. L’envoi attend maintenant, et restitue
la saisie en cas d’échec.

**La conversation ne s’ouvrait jamais.** À l’acceptation d’une demande, le
serveur rangeait l’identifiant de la demande dans `demande_active_id`,
alors que le front y lit « aucune demande en cours ». La version locale
mettait bien null. Les conversations restaient verrouillées à jamais.

**Aucun message d’accueil.** La version locale en envoyait un à
l’acceptation (« Bonjour, j’ai accepté votre dossier… »). Côté serveur, le
dossier changeait de statut en silence.

**Le transitaire ne voyait pas le nom du client.** Il venait du stockage
local du navigateur : sur un autre appareil — c’est-à-dire presque toujours
— la conversation s’affichait « — ». Le nom vient maintenant du serveur.

## Un problème d’ordre, invisible en test rapide

`datetime('now')` n’a qu’une précision à la seconde. Deux messages partis
dans la même seconde ont exactement le même `cree_le`, et SQLite les rend
alors dans un ordre arbitraire : le message d’accueil du transitaire pouvait
s’afficher après la réponse du client. Le `rowid` sert maintenant de
départage, et il est exposé au front sous le nom `seq`.

## Cache : une erreur qui a coûté une heure

Le `max-age=3600` mis sur les JS a continué de servir l’ancien `api.js` au
navigateur pendant tout le développement : les tests passaient sur le
fichier, le navigateur exécutait du code périmé — et rien ne le signalait.
Passage en `no-cache` : revalidation systématique, donc `304` quand rien
n’a changé, jamais de code périmé.

## Tests

`serveur/_tests/messagerie.js` : **43 vérifications**, dont l’isolation,
l’ordre des messages de la même seconde, et l’ouverture de la conversation
après acceptation.

Total serveur : **189** (`npm test`).

---

## Vitesse sur telephone (audit Playwright + Edge auTelephone reel)

### Constat
Le site ne ramerait pas : 868 Ko au total, script d'affichage seul, serveur a 2-8 ms.
Le risque etait la lenteur d'affichage, pas la surcharge.

### Corrections appliquees
1. **Compression gzip** (`serveur/compression.js`, zlib integre, aucune dependance)
   - 469 Ko -> 231 Ko sur un ensemble de ressources ; accueil 433 -> 226 Ko
   - Premier essai : cassait le CSS (gzip par morceau au lieu d'un seul flux). Corrige.
2. **Polices hebergees** (`vendor/polices/`, `css/polices.css`)
   - Google Fonts supprimé : coutait ~2 s sur 3G, bloquait le rendu, transmettait l'IP des visiteurs a Google
   - Polices variables : 4 declarations @font-face au lieu de 16 redondantes
   - `font-display: swap` : cout restant 28 ms
   - CSP durci : plus aucune source Google autorisee
3. **Images en WebP** : hero 154 -> 98 Ko, fret 56 -> 34 Ko (-37 %)
   - `image-set()` avec JPEG en repli pour les navigateurs sans cette fonction
4. **Favicon** : absent, donc 404 sur chaque page. Cre et branche sur les 23 pages.
   - IMAGE PROVISOIRE : a remplacer par le logo definitif

### Resultat (mediane de 5 essais, ecran de 390 px)
| page      | 3G avant | 3G maintenant | 4G maintenant |
|-----------|----------|---------------|---------------|
| accueil   | 3 264 ms | **756 ms**    | **468 ms**    |
| connexion | 1 072 ms | **620 ms**    | **404 ms**    |
| simulateur| 948 ms   | **620 ms**    | **388 ms**    |
| suivi     | 980 ms   | **628 ms**    | **392 ms**    |

### Non verifie
- Confort reel au doigt (liens de pied de page a 17 px)
- Repli JPEG d'image-set : necessiterait un navigateur sans cette fonction
- Materiel : ni telephone ni CPU de telephone reel testes

---

## Logo « Orbite » (choix de l utilisateur)

### Source
`logos_vyrixcoli.pdf`, page 6 — proposition 5 sur 6.

### Methode
Les traces vectoriels ont ete extraits du PDF avec PyMuPDF, puis
rejoues tels quels dans les SVG : le logo n'est pas redessine a l'oil.
La palette relevee dans le document est confirmee par les tracs, et
corrigee au passage : le document annonce « #1E5B », code invalide ;
la valeur reelle est **#1E5BFF**.

Palette : marine #0A1A3A · bleu #1E5BFF · cyan #22D3EE · orange #FF6B3D
(le document indique #FF6B3D ; le bleu eclaire #4C8DFF sert a la
variante fond sombre).

### Fichiers produits
| fichier | usage |
|---|---|
| `images/logo-orbite.svg` | en-tete (fond clair) |
| `images/logo-orbite-sombre.svg` | pied de page (fond marine) |
| `images/favicon.svg` | onglet de navigateur |
| `images/apple-touch-icon.png` | ecran d'accueil iOS (le SVG y est ignore) |
| `images/icon-192.png`, `icon-512.png` | application installee |

La variante favicon suit le document : sans les orbites, invisibles a
16 px. Seule la planete, le « V » et la piece sont gardes.

### Dans les pages
Le mot-symbole reste du TEXTE, avec « Rix » en bleu — lisible par un
lecteur d'ecran et selectionnable, ce qu'une image ne permet pas.
Les 23 pages ont ete traitees, avec controle final sur chacune.

### Remplace
L'icone provisoire dessinee au prealable (« V » sur fond bleu) est
remplacee : elle n'existait que pour supprimer une 404.

---

## Enregistrement video du site

### Demande
« un enregistrement d ecran de toutes les fonctionnalites du site »

### Solution
Pas d extension : Playwright enregistre nativement la page, mais il
lui faut `ffmpeg` pour ecrire le fichier.
- `npx playwright install ffmpeg` (3,8 Mo, dans %LOCALAPPDATA%)
- `ffmpeg-static` dans _dev (79 Mo) uniquement pour l encodage H.264

### Fichiers
| script | role |
|---|---|
| `_dev/visite-video.js` | parcourt le site et enregistre, en 5 chapitres |
| `_dev/convertir-mp4.js` | webm -> mp4 + assemblage en une video unique |
| `_dev/verifier-mp4.js` | controle codec, resolution, duree |
| `_dev/images-des-videos.js` | extrait des images pour verifier le contenu |

### Points de conception
- **Legende incrustee** : un bandeau pose DANS la page, donc visible
  dans la video. Le spectateur sait ce qu il regarde. Pas de
  manipulation d image apres coup.
- **Donnees reelles** : comptes, dossier accepte, messages. Sans cela
  les ecrans sont vides et la video ne montre rien du site.
- **Rythme** : premiere version a 4 s par page — trop rapide pour lire.
  Portee a ~7 s, avec defilement lent puis retour.
- **Format** : Playwright n ecrit qu en WebM/VP9, refuse par WhatsApp
  et par le lecteur Windows. Conversion en H.264 yuv420p obligatoire.

### Resultat
5 chapitres, 3 min 40 au total, 4,2 Mo.
`vyrixcoli-visite-complete.mp4` : la visite d une traite.

### Refait depuis
    node _dev/visite-video.js        puis    node _dev/convertir-mp4.js

---

## Icones de dossier (Windows)

### Demande
Deux icones deposees a la racine, a utiliser pour le dossier VyRixcoli
et ses sous-dossiers. Choix de l utilisateur : racine en « circuit
orange », sous-dossiers en « bitcoin ».

### Ce qu exige Windows
Trois conditions, toutes necessaires, et aucune ne signale d erreur si
elle manque :
1. un `desktop.ini` dans le dossier, contenant `IconResource` ;
2. le dossier porte l attribut « systeme » ;
3. le `desktop.ini` est cache ET systeme.

### Tailles
Les .ico fournis ne contenaient qu une seule image, 256 px.
L Explorateur affiche pourtant les dossiers en 16, 32 et 48 px, et
aurait reduit l image lui-meme. Les .ico poses contiennent sept
tailles : 16, 24, 32, 48, 64, 128, 256.

### Fichiers
- racine `E:\VyRixcoli` : `dossier-circuit.ico`
- 10 sous-dossiers : `dossier-bitcoin.ico` + `desktop.ini`
- originaux deposes,ranges dans `_dev/icones-dossier/`

### A savoir
- `desktop.ini` et l icone sont a la racine, donc servis par le site.
  `verif-site.js` les tolere explicitement, avec la raison en commentaire.
- Les sous-dossiers du site (css, js, pages, images, vendor) portent
  aussi ces deux fichiers. Sans effet sur le fonctionnement, mais
  prudent de les retirer avant une mise en ligne.
- L Explorateur garde les icones en memoire : F5, ou redemarrage.

### Extension a toute la profondeur
L utilisateur a demande aussi les sous-sous-dossiers, « aucun dossier
non personnalise » — y compris l interieur de node_modules.

- 330 dossiers traités, 0 echec, verifie sur disque
- icone multi-tailles 16/32/48/256 px, 119 Ko
- volume ajoute : environ 38 Mo de doublons

Deux consequences, a dire et non a cacher :
- node_modules est recree a chaque `npm install` : les icones posees
  dedans disparaitront. Il faut relancer le script apres.
- 38 Mo de copies identiques. La version 16/32/48 seule pesserait
  8 Ko (2,7 Mo au total) mais serait floue en vue « grandes icones ».

### Lecon
Trois controles de suite ont announce un defaut inexistant, pour trois
raisons distinctes : expression reguliere trop permissive, fins de
ligne non normalisees, et gabarit de comparaison jamais formate. Un
controle qui se trompeAlarmant 比 aucun controle : on cesse de l ecouter.

---

## Simulateur : des taux officiels

### Source
Brochure officielle de la Direction Generale des Douanes du Benin,
page 27 (« Comment calculer les droits et taxes ») :
https://douanes.gouv.bj/storage/2020/10/brochure-douane2-mobile.pdf

Le tarif de reference est le TEC (Tarif Exterieur Commun) de l Union :
https://douanes.gouv.bj/?p=4427 renvoie en 404, le document n est plus
accessible a cette adresse.

### Ce qui change
| poste | avant | maintenant |
|---|---|---|
| PCS | 1 % (invente) | **0,8 %** |
| PS | absent | **0,2 %** |
| RAU | absent | **0,5 %** |
| AIB | absent | **1 %** |
| RI | absent | **10 000 FCFA** par declaration |
| RS | 1 % | 1 % (correct) |
| PC | 0,5 % | 0,5 % (correct) |
| DD | categories inventees 0–35 % | **demande a l utilisateur** |
| fourchette | ±15 % inventee | supprimee, total unique |

### Erreur de fond corrigee
Le prelevement communautaire depend de l **ORIGINE** de la marchandise
(UEMOA -> PCS, CEDEAO -> PC, UE -> PS), pas du pays de destination.
L ancienne version appliquait tous ces taux a plat.

### Bug ancien decouvert au passage
Le selecteur de pays envoyait `benin`, `senegal`… alors que la table
attend `BJ`, `SN`. `tvaParPays[pays]` valait donc toujours undefined :
**la TVA par pays n avait jamais fonctionne**, tout retombait sur 18 %.
Niger (19 %) et Guinee-Bissau (15 %) etaient donnes faux.

### Verification
`node _dev/tester-simulateur.js` reproduit l exemple chiffre de la
brochure (1 000 000 FCFA, DD 20 %) et compare poste par poste.
5 postes conformes, 4 origines conformes.

### Reserve
Brochure datee de 2020. A faire confirmer aupres de la Douane. Un lien
vers le calculateur officiel du GUCE est propose sur la page.
