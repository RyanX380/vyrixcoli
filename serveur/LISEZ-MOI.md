# Serveur VyRixcoli

Backend Node.js. Servit le site et expose l'API.

## Démarrer

```bash
cd serveur
npm install      # une seule fois
npm start
```

Puis ouvrir **http://localhost:3000**

> Le site ne fonctionne plus en `file://` : il a besoin du serveur.
> C'est inseparable d'un service réel — des données partagées entre
> navigateurs et des mots de passe réellement vérifiés.

## Tests

```bash
cd serveur && npm test
```

239 vérifications (6 suites) au total :

| Fichier | Vérifie |
|---|---|
| `_tests/auth.js` | inscription, connexion, sessions, hachage |
| `_tests/securite.js` | limitation de débit, changement de mot de passe, en-têtes |
| `_tests/dossiers.js` | isolation entre utilisateurs, demandes |
| `_tests/documents.js` | téléversement, traversée de chemin, notifications |
| `_tests/messagerie.js` | conversations, messages, autorisations |
| `_tests/estimation.js` | estimation des délais, mode de transport, réajustements |

Chaque suite utilise une base jetable dans le dossier temporaire :
elles ne touchent jamais les vraies données.

## Fichiers

| Fichier | Rôle |
|---|---|
| `server.js` | démarrage, fichiers statiques, gestion des erreurs |
| `config.js` | port, secret de session, règles — tout ce qui dépend de l'environnement |
| `db.js` | schéma SQLite et raccourcis de requêtes |
| `sessions.js` | création, lecture, destruction des sessions |
| `routes/auth.js` | inscription, connexion, déconnexion, « qui suis-je » |
| `routes/dossiers.js` | dossiers, demandes, expiration automatique |
| `routes/documents.js` | téléversement, téléchargement, notifications |
| `convertir.js` | traduction base ↔ front (un seul fichier à corriger si la forme change) |
| `injecter.js` | place la session et les données dans le HTML |
| `fichiers.js` | stockage sur disque des justificatifs |
| `donnees/` | base SQLite et fichiers téléversés — **jamais servis** |

## Sécurité en place

- Mots de passe hachés en **bcrypt** (10 tours), jamais stockés en clair.
- Le cookie ne contient qu'un jeton aléatoire de 256 bits ; tout le
  reste reste côté serveur. Il est `httpOnly` et `SameSite=Lax`, donc
  le JavaScript de la page ne peut pas le lire.
- Un e-mail inconnu et un mauvais mot de passe renvoient **le même
  message et le même temps de réponse** : impossible d'énumérer les
  comptes inscrits.
- `serveur/`, `node_modules/`, `_dev/` et `_sauvegarde/` ne sont pas
  accessibles en HTTP.
- Le hash n'est jamais renvoyé au client.
- Un dossier n'est jamais renvoyé à quelqu'un qui n'en est pas
  propriétaire : le contrôle est sur le serveur, et la réponse est
  « introuvable » afin de ne pas révéler l'existence des autres.
- Les fichiers déposés portent un nom généré par le serveur. Le nom
  d'origine n'est jamais utilisé sur le disque : un `../../config.js`
  n'a aucun effet. Un dossier par utilisateur sur le disque.
- Types de fichiers acceptés : liste blanche (PDF, images, Word,
  Excel, CSV). 8 Mo maximum.
- **Limitation de débit** sur `/api/connexion` et `/api/inscription`.
  Fenêtre glissante, deux compteurs : un par IP, un par adresse visée.
  Le compteur par cible est la vraie protection — un attaquant peut
  changer d'adresse, pas d'e-mail. Les seuils par IP sont volontairement
  hauts : au Sénégal et au Bénin, les opérateurs mobiles partagent
  massivement les adresses IP (CGNAT), un seuil bas bannirait des gens
  qui n'ont rien fait.
- **Le HTML n'est jamais mis en cache** (`no-store, private`) : il porte
  la session. Un CDN, un proxy ou le navigateur pourraient resservir la
  page d'une autre personne, ou une version périmée où l'utilisateur
  semblait connecté. Les CSS et JS sont en `no-cache` avec ETag : le
  navigateur les redemande et reçoit un `304` s'ils n'ont pas changé.
- **CSP avec nonce** : un jeton aléatoire par réponse, déclaré dans
  l'en-tête et posé sur chaque script inline. `'unsafe-inline'` aurait
  été plus simple, et aurait annulé la protection.
- Un e-mail déjà inscrit ne renvoie pas « ce compte existe » : ce
  serait un service gratuit d'énumération des comptes.

## Avant la mise en production

```bash
# 1. Générer un secret de session, une seule fois, et le conserver
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Puis, au démarrage du serveur :

```
NODE_ENV=production
SECRET_SESSION=<le secret ci-dessus>
PORT=3000
```

**Sans `SECRET_SESSION`, le serveur refuse de démarrer en production.**

## Ce qui est fait

Authentification, dossiers, demandes, téléversement des justificatifs,
notifications, expiration automatique des demandes, messagerie, suivi,
estimation des délais et paiement de démonstration.

## Mot de passe

Un utilisateur connecté peut changer son mot de passe depuis
la page « Mon compte ». Le changement est immédiat et **ferme toutes ses
sessions**, y compris celle-ci : il doit se reconnecter.

Le « mot de passe oublié » reste à faire : il exige d'envoyer un e-mail,
c'est-à-dire de choisir un service d'envoi, ce qui est une décision
commerciale et pas technique. Tout le reste (jeton, expiration,
interface) est déjà en place dans le modèle de données.

## Ce qui n'est pas fait encore

Favoris, avis et paiement réel : le « paiement de démonstration » est une
simulation (route `/paiement/confirmer` côté client, désactivable via
`VYR_PAIE_DEMO=0`). Un prestataire et un webhook signé restent nécessaires
pour encaisser. Les tables de ces fonctions existent déjà dans `db.js`,
mais les routes correspondantes ne sont pas encore écrites.

## Choix techniques

- **SQLite via `node:sqlite`** (module natif Node ≥ 22.5) : aucune
  dépendance à compiler. Si le volume grossit, la bascule vers
  PostgreSQL se fait en modifiant `db.js` uniquement — les tables sont
  déjà écrites en SQL standard.
- **Trois dépendances** : `express`, `bcryptjs` et `multer` (réception des
  justificatifs).
- Sessions en base : elles sont annulables (déconnexion forcée de tous
  les appareils si un compte est compromis), ce qu'un JWT seul ne
  permet pas.