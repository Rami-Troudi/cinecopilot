# Financements · application locale

Sur la page **Financements**, le sélecteur **Projet de financement** permet d’ouvrir
**Les Voix de Carthage**. Le projet appartient à la base Prisma et les évaluations
utilisent des sources officielles. Le mode **Catalogue local** ouvre les fiches enregistrées dans le navigateur et des exemples signalés. Il peut collecter un extrait public pour revue et fonctionne sans modèle IA.

## Lancer l’application sous PowerShell

Depuis la racine du dépôt, installer les dépendances et préparer une base SQLite
temporaire avec les cinq évaluations issues de la capture officielle de Phase 5.

```powershell
npm ci
npm run prisma:generate -w @cine/api
npm run build -w @cine/api
$demo = npm run demo:funding -w @cine/api --silent | ConvertFrom-Json
$env:DATABASE_URL = $demo.databaseUrl
$env:HOST = '127.0.0.1'
$env:INTELLIGENCE_URL = 'http://127.0.0.1:3100'
$env:FUNDING_ANALYSIS_TIMEOUT_MS = '960000'
node apps/api/dist/main.js
```

Pour conserver les résultats après un redémarrage, relancer NestJS avec le même
`DATABASE_URL`. Relancer l’import crée une autre base et de nouveaux identifiants.
Pour une base neuve sans la capture, utiliser `node scripts/prisma.cjs migrate deploy`
depuis `apps/api` et y créer le projet Prisma avant d’utiliser le sélecteur.

Dans un deuxième terminal, à la racine du dépôt, démarrer Next.js.

```powershell
$env:CINE_API_URL = 'http://127.0.0.1:3001'
npm run dev:web
```

Si l’API utilise `CINE_WRITE_TOKEN`, configurer la même variable dans les deux
terminaux. Elle reste côté serveur. Ouvrir
[Financements · Les Voix de Carthage](http://127.0.0.1:3000/financements?project=les-voix-de-carthage).

### Consulter une capture hors ligne

La consultation des cinq évaluations et de leur historique fonctionne avec
Next.js, NestJS et la base SQLite. Dans le dossier IDFA IBF Europe, ouvrir la
condition de stade pour comparer **Développement** et **Post-production**. Dans
le dossier EACEA, ouvrir la preuve du règlement à la page 12, puis répondre
**Télévision**, **Oui** pour le documentaire de création et **Oui** pour l’activité
de production. Après réévaluation, le critère de durée indique **Satisfaite**
(72 min pour 50 min requises). L’éligibilité reste **À vérifier** parce que la liste
des conditions obligatoires est incomplète. Le menu d’historique donne accès à
l’évaluation initiale, et la dernière évaluation reste visible après actualisation.

L’API limite la réutilisation à 24 heures après la collecte des documents. Si la
capture a dépassé ce délai, lancer une nouvelle recherche ou réimporter la capture
avec `npm run demo:funding -w @cine/api --silent -- --answered` et utiliser le
`databaseUrl` retourné. Cette option importe une simulation des trois réponses
à la date de capture et permet de comparer les deux évaluations archivées dans
l’historique. Les réponses simulées ne constituent pas des renseignements vérifiés
sur le candidat.

### Lancer la recherche réelle avec Qwen et SearXNG

Si les conteneurs de ce poste existent déjà et publient leurs ports sur loopback,
les réutiliser avec `docker start cine-ollama cinecopilot-search-searxng-1`.
Pour une première installation, utiliser Docker Desktop en mode conteneurs Linux,
puis les commandes suivantes à la racine du dépôt. Choisir le bloc de démarrage
adapté à l’installation existante.

```powershell
$env:SEARXNG_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
docker compose -f infra/searxng/compose.yml up -d
docker run --detach --name cinecopilot-ollama --gpus all -p 127.0.0.1:11434:11434 -e OLLAMA_NO_CLOUD=1 -e OLLAMA_HOST=0.0.0.0:11434 -e OLLAMA_NUM_PARALLEL=1 -v cinecopilot-ollama:/root/.ollama ollama/ollama@sha256:910d0d8107b538fb0894e63163eb195de0cc7aefcbc666dc62d3b18f71124592
docker exec cinecopilot-ollama ollama pull qwen3.5:9b
(Invoke-RestMethod http://127.0.0.1:11434/api/tags).models.name
(Invoke-RestMethod 'http://127.0.0.1:8080/search?q=fonds+cinema+documentaire+Tunisie&format=json').results.Count
```

Le bloc Ollama conteneurisé utilise un GPU NVIDIA compatible Docker Desktop. Le
[README racine](../../README.md) décrit aussi le démarrage d’Ollama natif. Le
serveur Ollama doit conserver `OLLAMA_NO_CLOUD=1`.

Dans un troisième terminal, lancer Intelligence Engine avec une fenêtre de
8 192 jetons et un délai global compatible avec une analyse complète.

```powershell
$env:HOST = '127.0.0.1'
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
$env:OLLAMA_URL = 'http://127.0.0.1:11434'
$env:OLLAMA_MODEL = 'qwen3.5:9b'
$env:FUNDING_MAX_RUN_MS = '900000'
$env:FUNDING_OLLAMA_TIMEOUT_MS = '120000'
$env:FUNDING_OLLAMA_CONTEXT_TOKENS = '8192'
npm run start -w @cine/intelligence
```

Vérifier `Invoke-RestMethod http://127.0.0.1:3100/health`, puis cliquer sur
**Rechercher des financements**. La recherche s’exécute en arrière-plan. Le suivi
reprend après rechargement du même onglet. Les résultats partiels restent
consultables et un échec laisse les évaluations précédentes disponibles.

## Contrat côté navigateur

Next.js transmet les requêtes au projet MVP `les-voix-de-carthage` via le serveur
local. La passerelle accepte uniquement les opérations ci-dessous, le domaine de
boucle locale et les requêtes de même origine dans le navigateur.

| Interface Next.js | Route NestJS sous `/api/projects/les-voix-de-carthage` |
| --- | --- |
| `GET /api/funding/project` | `GET` sur le projet |
| `POST /api/funding/runs` | `POST /funding-runs` |
| `GET /api/funding/runs/:id` | `GET /funding-runs/:runId` |
| `GET /api/funding/opportunities` | `GET /funding-opportunities` |
| `GET /api/funding/opportunities/:id` | `GET /funding-opportunities/:id` |
| `GET /api/funding/opportunities?history=1&callId=:callId` | Même requête d’historique sur la route de liste |

Le schéma complet, les états de file, les erreurs et les règles de fraîcheur
figurent dans le [contrat de l’API](../api/FUNDING_HANDOFF.md).
Ce MVP utilise un seul projet Prisma exposé à un utilisateur local. Il ne
dispose pas d’identité multi-utilisateur ni d’autorisations par propriétaire.
La recherche dépend des sites officiels et peut prendre plusieurs minutes.

## Vérifier les parcours

```powershell
npx playwright install chromium
npm run check
npm run lint
npm run build
npm run test --workspaces --if-present
npm test
```

Le test de réévaluation modifie la base de démonstration. Utiliser un import
initial encore dans la fenêtre de 24 heures. Arrêter Intelligence Engine, Ollama
et SearXNG pour vérifier la réévaluation hors ligne et la conservation des cinq
évaluations si une nouvelle recherche échoue.

```powershell
$env:CINE_FUNDING_E2E = '1'
$env:CINE_FUNDING_SCREENSHOTS = Join-Path $env:TEMP 'cinecopilot-funding-screenshots'
npx playwright test tests/funding.spec.ts --grep-invert 'starts a real research'
```

Pour tester une recherche réelle avec les services démarrés, lancer ensuite le
cas de test dédié. Il ajoute ses évaluations à la même base.

```powershell
$env:CINE_FUNDING_LIVE = '1'
npx playwright test tests/funding.spec.ts -g 'starts a real research'
```
