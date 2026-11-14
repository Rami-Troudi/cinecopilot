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
d'un texte fourni par le futur collecteur. Les métadonnées incluent `sourceUrl`,
`retrievedAt`, `demo` et éventuellement `page`. Un champ inconnu vaut `null` et
chaque champ renseigné contient une valeur et une citation littérale. Le statut
`EXCERPTS_MATCHED` confirme uniquement que les citations apparaissent dans le
texte. La validation du caractère officiel de la source et de l'interprétation
des critères relève des prochaines phases. Ce contrat interne est indépendant
des matches historiques stockés par Prisma.

`npm test -w @cine/intelligence` lance les tests avec des fixtures de
démonstration et des fournisseurs simulés. `npm run build` et `npm run check`
vérifient le monorepo.
