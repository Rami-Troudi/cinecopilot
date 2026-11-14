# Agora — Espace de création audiovisuelle

Frontend de démonstration d’un espace de travail audiovisuel pour la Tunisie et la francophonie. Le dashboard reprend la maquette fournie : palette cinéma, logo original, bandeau projet, financements, carte et copilote.

## Démarrer le frontend

Prérequis : Node.js 22 ou plus récent et npm.

```powershell
npm install
npm run dev:web
```

Ouvrir http://localhost:3000. Aucun backend, base de données ou modèle IA n’est nécessaire pour cette démonstration. Les tuiles de la carte nécessitent un accès à OpenStreetMap ; les lieux restent accessibles par leur liste en cas d’échec réseau.

Sur la machine de travail, un Node portable a été installé dans le dossier temporaire. Le script suivant le détecte si Node n’est pas dans PATH :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-local.ps1
```

Le runtime temporaire peut être supprimé par Windows ; une installation normale de Node est préférable à long terme.

## Vérifier et compiler

```powershell
npm run lint
npm run prisma:generate -w @cine/api
npm run check
npm run build:web
# Serveur de développement actif dans un autre terminal :
npx playwright install chromium
npm test
node scripts/audit.mjs
node scripts/capture.mjs
```

Production : après `npm run build:web`, exécuter `npm run start -w @cine/web`.

## Parcours

- `/` : dashboard, candidature, aperçu cartographique, chat et timeline.
- `/projets` : sélection et édition du projet, financement et checklist documentaire.
- `/financements` : recherche, filtres, tri, favoris et détails de provenance.
- `/festivals` : catalogue, conditions de première et stratégie interactive.
- `/carte` : carte MapLibre, recherche, filtres, marqueurs et inspection des lieux.
- `/reseau` : profils fictifs, activités et sélection de contacts.
- `/copilote` : conversation étendue, contexte du projet et réponses simulées.
- `/recherche` : recherche transversale.
- Les anciennes routes anglaises redirigent vers les nouvelles pages.

## Architecture

`apps/web/data/demo.ts` centralise les données typées. `DemoProvider` gère projet actif, projets édités, favoris, checklists et conversations par projet dans le stockage local du navigateur. Le stockage utilise une clé versionnée et résiste aux données invalides ou au stockage indisponible.

`lib/demo-service.ts` expose le contrat `CopilotService` pour remplacer ultérieurement la simulation par un service d’IA locale. Le client API existant est conservé pour la future intégration ; les nouvelles routes n’en dépendent pas.

Les composants du dashboard sont réutilisés dans les pages secondaires. La carte est chargée à la demande. `scripts/prepare-web.mjs` copie le worker de la version MapLibre installée au démarrage et au build.

La feuille de style utilise des variables CSS centralisées. Les polices Inter et Playfair Display sont installées localement. Le logo SVG embarque le bitmap original et applique un filtre de transparence/recoloration, sans redessiner sa forme.

## Limites de la démonstration

Les opportunités, montants, échéances, scores, indicateurs et profils ne sont pas des informations réelles vérifiées. Les sites institutionnels sont des liens de contexte et ne constituent pas des preuves pour les exemples affichés.

Le chat utilise des réponses prédéfinies, pas un modèle IA. Aucune candidature et aucun message professionnel ne sont envoyés. La checklist stocke des statuts, pas des fichiers privés. Authentification, téléversement documentaire, veille automatique, collaboration, analyse Script → Location et IA locale restent à connecter. Les sélections temporaires de festivals, contacts et repérages durent le temps de consultation de leur page.

Les photos illustrent les lieux et l’ambiance. Voir [crédits et licences](apps/web/public/assets/ASSETS.md) et [rapport de vérification](docs/QA.md).

## Services existants

- `apps/api` : API NestJS.
- `services/intelligence` : recherche et intelligence locale.
- `packages/contracts` : contrats partagés.
- `packages/map-engine` : primitives cartographiques existantes.

Les services backend n’ont pas été modifiés dans cette phase.
