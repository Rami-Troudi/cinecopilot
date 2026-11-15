# Agora — Espace de création audiovisuelle

Agora is a French-language, single-browser workspace for preparing an independent film project. The frontend needs Node.js 22 or newer. It runs without an API, database, or AI service.

## Run locally

With Node.js 22 or newer on Windows, launch the web app, the SQLite-backed API,
and the optional intelligence engine from the repository root.

```powershell
.\scripts\start-solution.ps1 -FundingCapture
```

Open http://127.0.0.1:3031. The launcher installs missing npm dependencies,
builds the services, migrates SQLite, and records logs in `.agora`. Use
`-SkipBuild` with an existing production build. `-FundingCapture` seeds the
official funding sample when creating the database. Omit it for a fresh
workspace. The launcher accepts custom ports and a data directory.

For the browser-only workspace in development, run `npm ci` and
`npm run dev:web`. Team dossiers and official funding require the local API.
Live discovery and AI assistance use separately configured SearXNG and Ollama.

## Search from the home page

Enter a public research request for locations, financing, or festivals and
distribution. The search combines domain-specific public pages, geographic
results from Wikipedia for locations, and the SearXNG web index when configured.
Agora shows short excerpts, links and collection dates where it read a page.
Search works without a model. A missing provider reduces coverage and is shown
with the results. Open **Espace de travail** for the saved projects and tools.

## Workspace tools

- Create and switch film projects. Record the synopsis, team, budget, stage, and premiere status.
- Enter funding and festival calls manually, search with configured SearXNG, or collect an excerpt from a public HTML or PDF source for review before saving. Captured excerpts retain the collection date and SHA-256 of the original document. Edit the entries and track applications. The workspace checks entered conditions for deadline, format, stage, country, runtime, and world-premiere requirements where applicable.
- Make a festival shortlist, review potential world-premiere conflicts, and export the application checklist and a draft assembled from the project profile.
- Add location coordinates and scouting notes, maintain a project shortlist, and use the bundled Tunisia boundary map. Open **Outils cartographiques** for measurements, drawing, views, and PNG/GeoJSON exports. Online basemaps and terrain require internet access.
- Add professional contacts and search across the catalog. The action plan and deadline panel use the active project's saved information.
- **Production** tracks crew assignments, a scouting agenda, tickets, and reports
  with a review cycle and Print → Save as PDF.
- **Équipe** supports local accounts, one-time invitations, and revision-checked
  shared dossiers. Open it to create the initial account.
- **Veille** keeps a browser-local watchlist, checks source fingerprints, and
  shows changes and retry history. Optional scheduled checking runs while
  Veille is open and visible.
- **Territoire et logistique** inspects the offline administrative map and
  imported WGS84 GeoJSON, and compares distances from saved scouting locations
  to imported service points.
- **Réseau professionnel** imports and exports CSV contacts. Use the headings
  Nom, Fonction, Organisation, Pays, E-mail, and Notes.

The sample funding calls, festival dates, and professional profiles are labeled as examples. Add entries from the rules you have reviewed. Compatibility only evaluates the criteria entered in Agora.

Data is saved in the browser for the current site address. In **À propos & crédits**, export a JSON backup and import it on the same or another browser. Import replaces the current workspace after confirmation. Treat backups as private files.

The [capability port matrix](docs/CAPABILITY_PORT.md) records coverage and outstanding work for each source project.

## Verification

Generate the Prisma client and build the shared packages before checking the full monorepo on a fresh checkout.

```powershell
npm run prisma:generate -w @cine/api
npm run build:web
npm run check
npm run lint
npx playwright install chromium --only-shell
# Start the web server in another terminal before running the browser suite.
npm test
npm run test -w @cine/api
npm run test -w @cine/intelligence
node --test apps/web/lib/research-monitor.test.mjs
```

`apps/api` and `services/intelligence` are retained alongside the web MVP. The local workspace uses browser storage. The separate official funding view for Les Voix de Carthage uses the local NestJS API and SQLite. See the [official funding setup](apps/web/FUNDING.md). Photo credits are in [ASSETS.md](apps/web/public/assets/ASSETS.md).

## Funding Intelligence · phases 0 et 1

Le service Intelligence utilise Node.js 20 ou supérieur. Démarrer Ollama en mode
local avec `OLLAMA_NO_CLOUD=1` dans son propre environnement, puis installer le
modèle avec `ollama pull qwen3.5:9b`. Voir la
[configuration locale d'Ollama](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features).
Le service accepte `OLLAMA_URL` sur l'adresse de bouclage ou une adresse IP
privée de confiance. `OLLAMA_MODEL` permet de sélectionner un autre modèle local.
Configurer SearXNG pour servir le format de recherche JSON sur `SEARXNG_URL`.

```bash
npm ci
npm run prisma:generate -w @cine/api
npm run dev:intelligence
```

`GET http://localhost:3100/health` indique si la recherche JSON répond, si Ollama
répond et si le modèle configuré figure dans la liste des modèles installés.
`modelInstalled: null` indique que cette liste est indisponible.

`extractFundingFacts(sourceText, sourceMetadata)` extrait des faits à partir
d'un texte fourni par le collecteur. Les métadonnées incluent `sourceUrl`,
`retrievedAt`, `demo` et éventuellement `page`. Un champ inconnu vaut `null` et
chaque champ renseigné contient une valeur et une citation littérale. Le statut
`EXCERPTS_MATCHED` confirme uniquement que les citations apparaissent dans le
texte. Le registre contrôle le périmètre officiel de la collecte. L'évaluation
des critères relève de la phase 3. Ce contrat interne est indépendant
des matches historiques stockés par Prisma.

`npm test -w @cine/intelligence` lance les tests avec des fixtures de
démonstration et des fournisseurs simulés. `npm run build` et `npm run check`
vérifient le monorepo.

## Funding Intelligence · phase 2

Le service interne expose `POST /research/funding/analyze`. Il combine les
points d'entrée officiels du registre et les résultats SearXNG. Un programme
trouvé sur un périmètre enregistré peut être collecté. Un résultat hors
registre apparaît dans `discovery` avec `PENDING_SOURCE_REVIEW` afin que son
organisme et ses URL puissent être vérifiés avant ajout au registre.

```json
{
  "project": {
    "country": "Tunisie",
    "format": "DOCUMENTARY",
    "stage": "DEVELOPMENT"
  },
  "options": { "collectOnly": true }
}
```

Envoyer ce corps en JSON à `http://127.0.0.1:3100/research/funding/analyze`.
`collectOnly` permet de contrôler la collecte réelle sans charger Qwen. Pour
l'analyse, retirer `options` ou passer `collectOnly: false`. SearXNG est facultatif
pour consulter le registre. Ollama doit être disponible pour produire des faits.

| Champ de réponse | Contrat proposé pour NestJS |
| --- | --- |
| `runId`, `status`, `warnings`, `collectedDomains` | Diagnostic de l'exécution, y compris les succès partiels. |
| `documents[]` | URL demandée et finale, type, empreinte SHA-256, date de collecte, couverture, erreurs de collecte et d'extraction. |
| `discovery[]` | Pistes issues de SearXNG et statut de validation de la source. |
| `results[]` | Programme identifié par `programKey`, faits, extraits et conflits. Chaque preuve porte une URL, les dates de collecte et de contrôle de la citation, ainsi que la page ou la section lorsqu'elle est disponible. |

Un champ absent ou contradictoire vaut `null`. Les observations qui divergent
restent dans `evidence`, avec leur provenance. `programKey` identifie le programme
dans le registre. Plusieurs périodes de candidature ou barèmes dans le même
programme nécessitent une consolidation par cycle avant la persistance.
`callStatus` peut être `OPEN`, `CLOSED`, `UPCOMING` ou `UNKNOWN`. L'état
`eligibilityStatus` reste `NEEDS_REVIEW` en phase 2. Cette route ne persiste
aucune donnée. Les résultats de production portent `demo: false` et les tests
marquent leurs fixtures `demo: true`.

La collecte respecte `robots.txt`, les refus HTTP et le périmètre de chaque
organisme. Elle valide la destination à chaque redirection et utilise l'adresse
IP publique déjà résolue. Elle réutilise les documents récents pendant dix
minutes avec leur date de collecte originale, et ignore les doublons d'URL ou
de contenu. La lecture PDF traite le texte sur 24 pages au plus. Les documents
scannés sans texte nécessitent une revue. Chaque analyse transmet au plus cinq
tranches de texte par document à Ollama et signale les limites atteintes.

Les plafonds se règlent avec `FUNDING_MAX_SOURCES` (16),
`FUNDING_FETCH_TIMEOUT_MS` (15000), `FUNDING_MAX_DOWNLOAD_BYTES` (6000000),
`FUNDING_MAX_REDIRECTS` (3) et `FUNDING_MAX_RUN_MS` (180000). Une seule
analyse simultanée est acceptée par le service. NestJS pilote les analyses
dans une file de tâches. Le [guide Financements](apps/web/FUNDING.md) décrit le
lancement des services, la consultation hors ligne et le test depuis le navigateur.

## Funding Intelligence · validation locale (phase 2.5)

Sous PowerShell, lancer depuis la racine du dépôt. Docker Desktop doit utiliser
le moteur Linux. Cette instance SearXNG est réservée à la machine locale. Elle
autorise la recherche JSON et transmet uniquement les requêtes génériques
construites par le planificateur aux moteurs publics.

```powershell
$env:SEARXNG_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
docker compose -f infra/searxng/compose.yml up -d
(Invoke-RestMethod 'http://127.0.0.1:8080/search?q=film+documentary+grant+Tunisia&format=json').results.Count
```

Avec Ollama installé nativement, quitter toute instance déjà active et lancer
`ollama serve` dans un terminal où `OLLAMA_HOST=127.0.0.1:11434` et
`OLLAMA_NO_CLOUD=1` sont définis. Dans un second terminal, lancer
`ollama pull qwen3.5:9b` et vérifier `ollama list`. Sur une machine NVIDIA
compatible avec Docker Desktop, l'alternative conteneurisée est la suivante.

```powershell
docker run --detach --name cinecopilot-ollama --gpus all -p 127.0.0.1:11434:11434 -e OLLAMA_NO_CLOUD=1 -e OLLAMA_HOST=0.0.0.0:11434 -e OLLAMA_NUM_PARALLEL=1 -v cinecopilot-ollama:/root/.ollama ollama/ollama@sha256:910d0d8107b538fb0894e63163eb195de0cc7aefcbc666dc62d3b18f71124592
docker exec cinecopilot-ollama ollama pull qwen3.5:9b
Invoke-RestMethod http://127.0.0.1:11434/api/tags
```

Le téléchargement des poids s'effectue avant l'inférence. Le port du
conteneur Ollama est publié sur loopback uniquement et le mode cloud est
désactivé côté serveur. Voir la [documentation Ollama](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features)
et la [configuration des formats SearXNG](https://docs.searxng.org/admin/settings/settings_search.html).

```powershell
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
$env:OLLAMA_URL = 'http://127.0.0.1:11434'
$env:OLLAMA_MODEL = 'qwen3.5:9b'
$env:FUNDING_MAX_RUN_MS = '900000'
$env:FUNDING_OLLAMA_TIMEOUT_MS = '240000'
# Valeur par défaut, validée sur un GPU de 8 Go.
$env:FUNDING_OLLAMA_CONTEXT_TOKENS = '8192'
npm run validate:live -w @cine/intelligence
# Diagnostic des sources uniquement, sans inférence
npm run validate:live -w @cine/intelligence -- --collect-only
```

Le script lance le serveur sur un port loopback éphémère et appelle
`POST /research/funding/analyze` pour un documentaire tunisien en développement.
Le rapport JSON indique le modèle installé et son empreinte, les domaines
consultés, le temps d'analyse, les tentatives et leur durée, les champs extraits
ou manquants, ainsi que les erreurs par source. Le script vérifie les citations
à partir du texte collecté avant découpage et renvoie un code non nul si un
contrôle automatique échoue. En mode analyse, il exige des faits cités pour au
moins trois organismes, des preuves HTML et un critère d’admissibilité issu
d’un PDF dont l’édition et le périmètre ont été vérifiés. Les réponses
JSON passent par Zod, et un champ invalide ou sans citation exacte est écarté.
Le rapport distingue les réponses de forme valide et celles qui apportent
au moins un fait. La présence littérale d'un extrait doit être
complétée par une vérification humaine de son sens, notamment pour les périodes,
les montants et les exceptions.

L’applicabilité accompagne chaque document collecté et chaque observation.
`facts` garde les informations HTML à titre documentaire, tandis que
`currentFacts` exige une édition applicable. Une édition de PDF revue est
liée à son URL officielle, à son empreinte SHA-256 et à ses passages sources.
Si l’éditeur remplace le fichier, son applicabilité redevient inconnue
jusqu’à la prochaine revue. Les PDF historiques restent dans le rapport de
collecte et sont écartés avant l’inférence.
