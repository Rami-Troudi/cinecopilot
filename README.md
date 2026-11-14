# CineCopilot

Local-first intelligence workspace for audiovisual creators. One film project drives funding, festival, location and professional-network recommendations.

## Apps
- `apps/web`: project-centric Next.js application.
- `apps/api`: NestJS audiovisual API.
- `services/intelligence`: local research, extraction and explanation service.
- `packages/map-engine`: MapLibre 2D/3D primitives and filming-location data.
- `packages/contracts`: shared audiovisual contracts.

## Run
```bash
npm install
npm run dev:web
npm run dev:api
npm run dev:intelligence
```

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
analyse simultanée est acceptée par le service. Le futur appel NestJS devra
adapter son délai ou exécuter cette analyse dans une tâche de fond.
