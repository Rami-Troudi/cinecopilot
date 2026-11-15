# API Financements

Pour la base de démonstration, le contrat exact côté interface et la
réévaluation hors ligne, voir le [guide d’intégration](FUNDING_HANDOFF.md).

## Préparer SQLite

Utiliser une nouvelle base SQLite ou mettre à niveau la base existante.
`DATABASE_URL` vaut par défaut `file:./dev.db`, chemin résolu depuis
`apps/api/prisma/schema.prisma`. Un chemin absolu convient pour un test isolé.

```powershell
# Base isolée facultative
$testDb = Join-Path ([IO.Path]::GetTempPath()) ('agora-financements-' + [guid]::NewGuid() + '.db')
$env:DATABASE_URL = 'file:' + ($testDb -replace '\\', '/')
npm run db:migrate -w @cine/api
npm run prisma:generate -w @cine/api
```

Pour une base créée auparavant par `prisma db push` avec l’ancien schéma, arrêter
l’API, sauvegarder le fichier SQLite et vérifier qu’il contient les tables
`FilmProject`, `Opportunity`, `Evidence` et `Match` sans historique de migration.
Lancer une seule fois `npm run db:baseline -w @cine/api`, puis
`npm run db:migrate -w @cine/api` et générer le client. Le baseline inscrit le
schéma existant dans l’historique. Une base neuve ou déjà gérée par ces
migrations n’a besoin que de `db:migrate`.

La migration des financements ajoute `FundingProgram`, `FundingCall`,
`FundingRun`, `FundingDocument` et `FundingEvaluation`. Les programmes sont
identifiés par leur clé de registre et leur statut de démonstration. Les appels
ont une clé de cycle canonique ; un cycle inconnu reste distinct d’un cycle
vérifié. Les évaluations sont immuables par analyse et par appel. Les résultats
des règles, les citations, l’applicabilité et les explications sont stockés dans
l’instantané d’évaluation. Les rapports de documents conservent URL, empreintes,
édition et horodatages. Les tables `Opportunity` et `Match` gardent leur sens
historique.

## Lancer en local

Démarrer Ollama (et SearXNG si disponible), puis, dans le terminal Intelligence :

```powershell
$env:FUNDING_MAX_RUN_MS = '900000'
$env:FUNDING_OLLAMA_TIMEOUT_MS = '120000'
$env:OLLAMA_URL = 'http://127.0.0.1:11434'
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
npm run dev:intelligence
```

Dans le terminal de l’API, réutiliser le `DATABASE_URL` de la migration :

```powershell
$env:INTELLIGENCE_URL = 'http://127.0.0.1:3100'
$env:HOST = '127.0.0.1'
npm run dev:api
```

Ouvrir Swagger sur `http://127.0.0.1:3001/api/docs`, puis le groupe Funding
Intelligence avec l’identifiant de projet `les-voix-de-carthage`. Un corps POST
vide lance une recherche avec le projet enregistré. Si `CINE_WRITE_TOKEN` est
configuré, il est exigé sur toutes les routes de financement. Exemple PowerShell :

```powershell
$base = 'http://127.0.0.1:3001/api/projects/les-voix-de-carthage'
$headers = @{ 'Idempotency-Key' = [guid]::NewGuid().ToString() }
if ($env:CINE_WRITE_TOKEN) { $headers['x-cine-write-token'] = $env:CINE_WRITE_TOKEN }
$job = Invoke-RestMethod "$base/funding-runs" -Method Post -ContentType 'application/json' -Body '{}' -Headers $headers
do {
  Start-Sleep -Seconds 5
  $job = Invoke-RestMethod "$base/funding-runs/$($job.id)" -Headers $headers
  $job | Select-Object id,status,attempts,errorCode,diagnostics
} while ($job.status -in @('QUEUED','RUNNING'))
$items = @(Invoke-RestMethod "$base/funding-opportunities" -Headers $headers)
$items | Select-Object id,cycle,callStatus,eligibility,score,demo
if ($items.Count) { Invoke-RestMethod "$base/funding-opportunities/$($items[0].id)" -Headers $headers }
```

## Questions d’éligibilité

Les nouvelles évaluations renvoient des `reviewBlockers` : preuve officielle
manquante, édition historique ou inconnue, inventaire obligatoire incomplet,
sources contradictoires, périmètre non résolu, données du projet absentes. Le
tableau `questions` associe à chaque question un intitulé, un `field` stable, un
`type` de saisie, des `options` et un `profileField` facultatifs, ainsi que les
`ruleIds` concernés. L’interface peut afficher ces questions indépendamment des
actions éditoriales qui exigent une preuve officielle à jour.

Après réponse, utiliser une nouvelle clé d’idempotence et envoyer les champs
renseignés dans `eligibilityProfile`. Ajouter `reuseRunId` pour réévaluer des
preuves de moins de 24 heures sans relancer la recherche. Les champs du projet,
comme `stage` et `runtimeMinutes`, proviennent toujours du projet. Laisser absents
ou nuls les champs sans réponse.

```json
{
  "eligibilityProfile": {
    "primaryExploitation": "TV",
    "creativeDocumentary": true,
    "fundingForProduction": true
  }
}
```

Le profil accepte aussi `applicantCountry`, `directorNationality`,
`directorResidence`, `producerNationality`, `producerResidence`,
`applicantLegalStatus` et `hasCoproduction`. Les pays utilisent les codes ISO à
deux lettres. Les statuts juridiques acceptés sont `INDIVIDUAL`,
`PRODUCTION_COMPANY`, `NONPROFIT` et `OTHER`. `hasCoproduction` indique
l’existence d’une coproduction. Des règles futures portant sur chaque partenaire,
les parts détenues ou plusieurs réalisateurs demanderont une extension
structurée du profil. Le profil est enregistré avec son analyse pour la
reproductibilité et transmis uniquement à l’évaluateur local.

## File de recherche et données

- POST renvoie `202`. Une requête sans clé pendant une recherche active réutilise
  cette recherche. La même clé rejoue sa recherche d’origine, même terminée. Une
  autre clé pendant une recherche active reçoit `409` et l’identifiant actif. Une
  nouvelle clé après la fin crée volontairement un nouvel historique.
- Un seul worker par processus d’API exécute les recherches l’une après l’autre.
  SQLite conserve une file bornée à 16 projets actifs. Le bail est renouvelé
  pendant le travail. Un arrêt propre remet en file le travail interrompu ; après
  un plantage, un bail expiré est récupéré au prochain suivi. Un moteur occupé ou
  une analyse expirée en mémoire sont retentés jusqu’à trois fois.
- L’analyse dispose de son propre délai de 16 minutes, réglable avec
  `FUNDING_ANALYSIS_TIMEOUT_MS`. L’évaluation a un délai séparé de 30 secondes.
  Un résultat partiel peut contenir des évaluations vérifiées utiles, avec les
  limites des sources ou du modèle dans les diagnostics.
- La liste renvoie la dernière évaluation enregistrée par appel, jusqu’à 100. Le
  détail accepte l’identifiant immuable d’évaluation et inclut ses rapports de
  documents. Les deux lectures utilisent SQLite. `evaluatedAt` indique la date de
  la décision et du statut d’appel enregistrés.
- La recherche publique ne reçoit que des valeurs reconnues de pays, de format et
  de stade. L’évaluation locale ajoute la durée, un budget en euros et les
  réponses fournies.
- Le modèle de sécurité est local et mono-utilisateur. Les routes de financement
  exigent une connexion de bouclage et un en-tête d’hôte local. Les requêtes
  relayées ou d’une autre origine sont refusées. Chaque recherche et chaque
  évaluation sont limitées à leur projet. Un déploiement multi-utilisateur
  exigerait une authentification et un contrôle de propriété des projets.
