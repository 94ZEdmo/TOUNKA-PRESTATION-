# TOUNKA PRESTATION

Application web qui met en relation clients, artisans et vendeurs de matériel.

## Contenu
- `frontend/` : interface (HTML, CSS, JavaScript)
- `backend/` : serveur Node.js, API et base de données SQLite
- `test/` : tests automatiques

Aucune bibliothèque à installer.

## Lancer sur un ordinateur
1. Installer Node.js (version 22.13 ou plus récente) : https://nodejs.org
2. Décompresser le dossier, ouvrir un terminal dedans.
3. `npm start`
4. Ouvrir http://localhost:3000

Tests : `npm test`

## Devenir administrateur
Créez d'abord votre compte dans l'application, puis sur le serveur :

    node backend/admin.js promouvoir 22901XXXXXXXX

Mot de passe oublié par un utilisateur (après avoir vérifié son identité) :

    node backend/admin.js motdepasse 22901XXXXXXXX NouveauMotDePasse

## API
| Méthode | Route | Rôle |
|---|---|---|
| GET | /api/references | métiers et lieux |
| POST | /api/auth/inscription, /api/auth/connexion, /api/auth/deconnexion | comptes |
| GET | /api/moi | compte connecté |
| GET, POST | /api/profils | rechercher, créer |
| GET, PUT, DELETE | /api/profils/:id | voir, modifier, supprimer |
| GET, POST | /api/demandes | devis et commandes |
| PATCH | /api/demandes/:id | accepter, refuser, terminer |
| GET, POST | /api/signalements | modération |

## Mise en ligne
- Choisir un hébergeur qui exécute Node.js ou Docker **avec un disque persistant** (sinon la base est effacée à chaque redémarrage).
- Activer HTTPS (indispensable pour protéger les mots de passe).
- Derrière le proxy de l'hébergeur, définir la variable `PROXY=1`.
- Variables : `PORT` (3000 par défaut), `DB_PATH` (emplacement de la base).
- Sauvegarder régulièrement le fichier de la base (arrêter le serveur avant de copier le dossier `data/`).

Avec Docker :

    docker build -t tounka .
    docker run -p 3000:3000 -v tounka-data:/data tounka

## À prévoir avant l'ouverture au public
- Vérification du numéro par SMS ou WhatsApp (aujourd'hui non vérifié).
- Politique de confidentialité et conditions d'utilisation, déclaration à l'autorité de protection des données (APDP au Bénin).
- Icônes de l'application et version Android pour le Play Store.
- Stockage des photos hors de la base si elles deviennent nombreuses.
