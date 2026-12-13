# VyRixcoli

VyRixcoli met en relation clients et transitaires : dossiers, demandes,
justificatifs, messagerie, notifications et suivi. Le site est servi par un
backend Node.js qui expose l'API et vérifie les sessions.

## Prérequis

- Node.js **>= 22.5** (module natif `node:sqlite`, aucune dépendance à compiler).

## Démarrer

```bash
cd serveur
npm install
npm start
```

Puis ouvrir http://localhost:3000.

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `SECRET_SESSION` | Secret de signature des cookies. Obligatoire en production ; secret temporaire généré au démarrage sinon. |
| `NODE_ENV` | `production` active les cookies sécurisés et exige `SECRET_SESSION`. Défaut : `developpement`. |
| `PORT` | Port d'écoute du serveur (défaut : 3000). |
| `VYR_PAIE_DEMO` | `1` autorise le paiement de démonstration (y compris en production), `0` le désactive. Sans variable : actif hors production, désactivé en production. |
| `PROXIES_DE_CONFIANCE` | IP des proxies autorisés à transmettre `X-Forwarded-For` (défaut : `127.0.0.1,::1` ; `aucun` ignore l'en-tête). |
| `VYR_BDD` | Chemin de la base SQLite (défaut : `serveur/donnees/vyrixcoli.db`). |

## Comptes de démonstration

Le jeu de données est installé par :

```bash
node _dev/preparer-demo.js
```

⚠️ Cette commande **remplace** la base et les fichiers téléversés.

- Client : `demo-client@vyr.local`
- Transitaire : `demo-transitaire@vyr.local`
- Mot de passe des deux comptes : `demo1234`

## Tests

```bash
cd serveur && npm test
```

**239 vérifications sur 6 suites** : `auth`, `securite`, `dossiers`,
`documents`, `messagerie`, `estimation`. Chaque suite utilise une base jetable
dans le dossier temporaire : les données réelles ne sont jamais touchées.

## Déploiement avec Netlify

Netlify ne sait pas exécuter ce serveur Node : un déploiement statique
renvoie **404 sur `/api/*`** (inscription, connexion, suivi). Il faut donc
héberger le serveur Node ailleurs (Render, Railway, VPS…), puis faire
passer Netlify en proxy.

### 1. Serveur Node (Render, Railway…)

Créer un **Web Service** avec :

- Langage : **Node**
- Build Command : `cd serveur && npm install`
- Start Command : `cd serveur && npm run start:demo`
- Variables : `NODE_ENV=production`, `SECRET_SESSION=<secret 32 octets>`,
  `VYR_PAIE_DEMO=1`, `PORT=<port fourni par l'hébergeur>`

`start:demo` installe le jeu fictif si la base est vide : cela couvre les
hébergements sans disque persistant. Les comptes créés pendant la démo
disparaissent au redémarrage — c'est attendu.

### 2. Netlify

```powershell
$env:VYR_API_HOST='https://mon-serveur.onrender.com'
node _dev/configurer-netlify.js
```

Toutes les requêtes sont renvoyées vers le serveur : les pages HTML y
sont injectées avec la session, et l'API y répond. Un simple proxy sur
`/api/*` ne suffit pas : les pages resteraient sans session et la
connexion rebondirait.

`PROXIES_DE_CONFIANCE` doit être réglé sur l'hébergeur du serveur pour
que la limitation de débit voie la vraie IP du visiteur.

## ⚠️ Démonstration

Démo uniquement, **données fictives**. Ne pas saisir de données réelles.

## Ne pas déployer

- `_dev/node_modules/`
- `_dev/captures/`
- `_sauvegarde/`
- `assets/tmp.tgz`
- `assets/package/`
- `serveur/donnees/*.db*` (base SQLite et fichiers téléversés)
