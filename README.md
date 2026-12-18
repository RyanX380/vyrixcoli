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
| `ACCES_GRATUIT_JUSQU_AU` | Date (AAAA-MM-JJ) de fin de l'accès gratuit : le paiement est laissé de côté jusque-là. Défaut : `2027-01-13`. `0` coupe le mode gratuit. |
| `RESEND_API_KEY` | Clé API Resend pour les e-mails (mot de passe oublié, contact). Sans elle, aucun e-mail n'est envoyé. |
| `EMAIL_EXPEDITEUR` | Adresse d'envoi vérifiée chez Resend. |
| `EMAIL_NOM_EXPEDITEUR` | Nom affiché dans l'e-mail (défaut : `VyRixcoli`). |
| `EMAIL_ADMIN` | Destinataire des messages de contact (défaut : `EMAIL_EXPEDITEUR`). |
| `VYR_URL_PUBLIQUE` | Adresse publique du site, utilisée dans les liens envoyés par e-mail (défaut : `http://localhost:<PORT>`). |
| `VYR_ADMIN_EMAIL` | Adresse du compte administrateur : ce compte reçoit le droit d'admin au démarrage puis à chaque connexion (pratique sans accès shell à l'hébergeur). |
| `FEDAPAY_SECRET_KEY` | Clé secrète FedaPay. Sans elle, le paiement reste en mode démonstration. |
| `FEDAPAY_API_BASE` | Adresse de l'API FedaPay (défaut : `https://sandbox-api.fedapay.com/v1`). |
| `FEDAPAY_WEBHOOK_SECRET` | Secret de signature du webhook de paiement (HMAC-SHA256 du corps brut). |
| `PROXIES_DE_CONFIANCE` | IP ou plages (CIDR) des proxies autorisés à transmettre `X-Forwarded-For` (défaut : `127.0.0.1,::1` ; `aucun` ignore l'en-tête). Sur Railway/Netlify, utiliser les plages privées de l'hébergeur : `127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,100.64.0.0/10`. |
| `VYR_BDD` | Chemin de la base SQLite (défaut : `serveur/donnees/vyrixcoli.db`). |
| `VYR_FICHIERS` | Dossier des justificatifs téléversés (défaut : `serveur/donnees/fichiers`). Sur un hébergeur sans disque persistant, monter un volume et pointer ici. |
| `SECRET_SAUVEGARDE` | Secret de chiffrement des sauvegardes (16 caractères min.). Sans lui, la sauvegarde chiffrée est refusée. |
| `VYR_SAUVEGARDES` | Dossier des sauvegardes chiffrées (défaut : `serveur/donnees/sauvegardes`). |
| `VYR_SAUVEGARDES_MAX` | Nombre de sauvegardes conservées (défaut : 7). |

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

**298 vérifications sur 9 suites** : `auth`, `securite`, `dossiers`,
`documents`, `messagerie`, `estimation`, `taxes`, `admin`, `emails`. Chaque
suite utilise une base jetable dans le dossier temporaire : les données réelles
ne sont jamais touchées.

## Déploiement avec Netlify

Netlify ne sait pas exécuter ce serveur Node : un déploiement statique
renvoie **404 sur `/api/*`** (inscription, connexion, suivi). Il faut donc
héberger le serveur Node ailleurs (Render, Railway, VPS…), puis faire
passer Netlify en proxy.

### 1. Serveur Node (Render, Railway…)

Créer un **Web Service** avec :

- Langage : **Node**
- Root Directory : **vide** (le `package.json` à la racine permet à
  Railpack de détecter Node ; sans lui, `npm` n’existe pas pendant le build)
- Build Command : `npm run build`
- Start Command : `npm run start`
- Variables : `NODE_ENV=production`, `SECRET_SESSION=<secret 32 octets>`,
  `VYR_PAIE_DEMO=1`, `PORT=<port fourni par l'hébergeur>`

`start:demo` installe le jeu fictif si la base est vide : cela couvre les
hébergements sans disque persistant. Les comptes créés pendant la démo
disparaissent au redémarrage — c'est attendu.

Pour conserver les données entre deux déploiements, monter un **volume** sur
l'hébergeur et régler `VYR_BDD` et `VYR_FICHIERS` dessus, par exemple
`/data/vyrixcoli.db` et `/data/fichiers`.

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

## Accès gratuit

Le paiement de l'abonnement transitaire est laissé de côté jusqu'au
`ACCES_GRATUIT_JUSQU_AU` (un mois par défaut) : pendant cette période, tous les
comptes sont traités comme en règle et aucun paiement n'est demandé. La page
Abonnement affiche la date de fin ; le formulaire de paiement revient ensuite.
Aucun prestataire Mobile Money n'est branché à ce jour.

## Administration

Sur un hébergeur sans accès shell, régler `VYR_ADMIN_EMAIL` sur l'adresse du
compte : il devient administrateur au démarrage s'il existe déjà, sinon à sa
première connexion. En local :

```bash
node _dev/creer-admin.js votre-email@exemple.com        # donne le droit admin
node _dev/creer-admin.js votre-email@exemple.com --retirer
```

Le compte connecté voit alors le lien **Administration** dans son menu
(`/pages/admin.html`). L'interface permet de :

- vérifier ou refuser un transitaire (il devient visible par les clients une
  fois vérifié) ;
- lire les messages du formulaire de contact ;
- réinitialiser un mot de passe oublié (mot de passe temporaire affiché une
  seule fois, à transmettre soi-même).

Les messages de contact sont enregistrés en base et notifiés par e-mail à
`EMAIL_ADMIN` si Resend est configuré.

Depuis la page Connexion, « Mot de passe oublié ? » envoie un lien de
réinitialisation valable une heure (nécessite `RESEND_API_KEY`). Sans
fournisseur d'e-mail, l'administrateur peut toujours générer un mot de passe
temporaire depuis cette page.

## Éditions saisonnières

Un thème de fête peut s'appliquer uniformément à tout le site depuis
l'administration : **Automatique** (selon la date), Noël, Nouvel An, Ramadan & Aïd,
Pâques, ou **Aucune**. Le réglage est stocké en base (table `reglages`) et
transmis à chaque page.

- `css/saisons.css` : palettes, dégradés, en-têtes, boutons, pied de page ;
- `js/saisons.js` : détection de la période, décor animé (neige, confettis,
  étoiles, œufs), titre saisonnier de l'accueil ;
- `serveur/saisons.js` : lecture et écriture du réglage ;
- `serveur/routes/admin.js` : `GET/POST /api/admin/saison`.

Hors période ou sur « Aucune », le site reste exactement comme d'habitude.

## ⚠️ Démonstration

Démo uniquement, **données fictives**. Ne pas saisir de données réelles.

## Ne pas déployer

- `_dev/node_modules/`
- `_dev/captures/`
- `_sauvegarde/`
- `assets/tmp.tgz`
- `assets/package/`
- `serveur/donnees/*.db*` (base SQLite et fichiers téléversés)
