# Guide d’intégration des financements

Le backend est prêt pour une intégration locale mono-utilisateur. L’interface
peut afficher les résultats et envoyer des réponses même lorsque les services de
recherche sont arrêtés, tant que SQLite contient des preuves récentes et
applicables. Une nouvelle recherche nécessite le service Intelligence local,
Ollama et, de préférence, SearXNG.

## Démonstration reproductible

Depuis la racine du dépôt, compiler l’API et importer la capture officielle revue
de la phase 5 dans une **nouvelle base SQLite temporaire**. La commande d’import
crée toujours sa propre base, quel que soit le `DATABASE_URL` de l’appelant.

```powershell
npm run prisma:generate -w @cine/api
npm run build -w @cine/api
$demo = npm run demo:funding -w @cine/api --silent | ConvertFrom-Json
$env:DATABASE_URL = $demo.databaseUrl
$env:HOST = '127.0.0.1'
npm run dev:api
```

La capture fournie contient les URL officielles, les empreintes des documents,
les extraits et les observations réels de la phase 5. Sa date de capture et
l’empreinte de l’audit des sources figurent dans `diagnostics.archive`. À
l’import, la base est réévaluée à la date de capture et comparée aux cinq
verdicts enregistrés. Elle porte sur Les Voix de Carthage, documentaire tunisien
de 72 minutes en développement. Quatre programmes demandent une revue. L’appel
IDFA IBF Europe de janvier 2027 écarte le stade de développement, car il exige la
post-production, du montage au premier montage. `demo: false` qualifie la source
officielle ; le film lui-même est le projet de démonstration d’Agora.

Dans un deuxième terminal, utiliser Swagger sur `http://127.0.0.1:3001/api/docs`
ou exécuter les commandes suivantes sur l’API de démonstration.

```powershell
$base = 'http://127.0.0.1:3001/api/projects/les-voix-de-carthage'
$headers = @{}
if ($env:CINE_WRITE_TOKEN) { $headers['x-cine-write-token'] = $env:CINE_WRITE_TOKEN }
$project = Invoke-RestMethod $base -Headers $headers
$items = Invoke-RestMethod "$base/funding-opportunities" -Headers $headers
$items | Select-Object @{n='program';e={$_.program.id}},eligibility,callStatus,score
$eacea = $items | Where-Object { $_.program.id -eq 'eacea:tv-online-documentary' }
$idfa = $items | Where-Object { $_.program.id -eq 'idfa:ibf-europe' }
$detail = Invoke-RestMethod "$base/funding-opportunities/$($idfa.id)" -Headers $headers
$detail.failedRules | ForEach-Object { $_.evidence }
$eacea.questions

# Nouvelle clé pour cette soumission de réponses hypothétiques.
$sourceRunId = $eacea.runId
$headers['Idempotency-Key'] = [guid]::NewGuid().ToString()
$body = @{
  reuseRunId = $sourceRunId
  eligibilityProfile = @{primaryExploitation='TV';creativeDocumentary=$true;fundingForProduction=$true}
} | ConvertTo-Json
$job = Invoke-RestMethod "$base/funding-runs" -Method Post -ContentType 'application/json' -Body $body -Headers $headers
while ($job.status -in @('QUEUED','RUNNING')) {
  Start-Sleep -Seconds 1
  $job = Invoke-RestMethod "$base/funding-runs/$($job.id)" -Headers $headers
}
$current = Invoke-RestMethod "$base/funding-opportunities" -Headers $headers
($current | Where-Object { $_.program.id -eq 'eacea:tv-online-documentary' }).rules |
  Select-Object id,status,actual,expected
```

Les trois réponses résolvent le périmètre EACEA : le contrôle de durée de
72 minutes passe de `UNKNOWN` à `PASS` face à la règle des 50 minutes, page 12
du PDF. La décision globale reste `NEEDS_REVIEW`, car l’inventaire obligatoire est
incomplet. L’identifiant de l’évaluation précédente renvoie toujours le résultat
d’origine.

Si la capture a plus de 24 heures, la réévaluation ordinaire renvoie
`409 funding_evidence_stale` ; les résultats d’origine restent consultables. Pour
une démonstration hors ligne reproductible à toute date, relancer l’import avec
`-- --answered`. Il importe dans une base neuve l’évaluation d’origine et une
évaluation hypothétique clairement signalée, à la date de capture. Le manifeste
donne les identifiants des deux évaluations. La liste affiche ensuite l’analyse
hypothétique, dont les diagnostics portent `HYPOTHETICAL_ANSWERS`. Les dates
historiques sont ainsi préservées, sans présenter une décision passée comme
actuelle.

## Contrat HTTP

Tous les chemins ci-dessous utilisent le préfixe `/api/projects/{projectId}`. Un
`GET` sur le préfixe lui-même renvoie le projet.

| Méthode et chemin | Réponse |
| --- | --- |
| `POST /funding-runs` | `202 FundingJob`. Lance une nouvelle recherche avec un corps vide ou un simple profil d’éligibilité. Avec `reuseRunId`, met en file une réévaluation déterministe depuis SQLite. |
| `GET /funding-runs/{runId}` | `200 FundingJob`, limité au projet. |
| `GET /funding-opportunities` | `200 FundingEvaluation[]`. Dernière évaluation par appel canonique, jusqu’à 100. `?history=1&callId={callId}` renvoie jusqu’à 100 évaluations immuables de cet appel, des plus récentes aux plus anciennes. |
| `GET /funding-opportunities/{id}` | `200 FundingEvaluation & { documents: DocumentReport[] }`. `id` est un identifiant d’évaluation immuable. |

```ts
type Country = string // code ISO alpha-2 reconnu, sans distinction de casse
type EligibilityProfile = {
  applicantCountry?: Country | null
  directorNationality?: Country | null
  directorResidence?: Country | null
  producerNationality?: Country | null
  producerResidence?: Country | null
  applicantLegalStatus?: 'INDIVIDUAL' | 'PRODUCTION_COMPANY' | 'NONPROFIT' | 'OTHER' | null
  primaryExploitation?: 'TV' | 'ONLINE' | 'THEATRICAL' | 'OTHER' | null
  creativeDocumentary?: boolean | null
  fundingForProduction?: boolean | null
  hasCoproduction?: boolean | null
}
type StartFundingRun = { reuseRunId?: string; eligibilityProfile?: EligibilityProfile }
type CallStatus = 'OPEN' | 'CLOSED' | 'UPCOMING' | 'UNKNOWN'
type Eligibility = 'ELIGIBLE' | 'INELIGIBLE' | 'NEEDS_REVIEW'
type JobStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED'
type FundingJob = {
  id: string; projectId: string; status: JobStatus; attempts: number
  engineRunId: string | null; errorCode: string | null
  createdAt: string; startedAt: string | null; completedAt: string | null
  diagnostics: null | {
    reuseRunId?: string
    analysisStatus?: 'FAILED' | 'PARTIAL_SUCCESS' | 'NO_EXTRACTED_OPPORTUNITIES' | 'SUCCESS'
    demo?: boolean; programs?: number; warnings?: string[]; extractionErrors?: string[]
    metrics?: { totalMs: number; searchMs: number; collectionMs: number; modelMs: number
      modelRequests: number; cacheHits: number; discoveredPrograms: string[]; evaluatedCandidates: number }
    archive?: { capturedAt: string; sourceAuditSha256: string; scenario: 'ORIGINAL' | 'HYPOTHETICAL_ANSWERS' }
  }
}
```

```ts
type Edition = {
  status: 'CURRENT' | 'HISTORICAL' | 'UNKNOWN'
  edition: string | null; cycle: string | null; officialUrl: string; retrievedAt: string
  reason: string; contentSha256?: string
  [sourceMetadata: string]: unknown
}
type Citation = {
  sourceUrl: string; excerpt: string; page: number | null; section: string | null
  value: unknown; retrievedAt: string; verifiedAt: string; extractedAt?: string
  sha256?: string; documentApplicability: Edition
  scopeContext?: { page: number | null; excerpt: string; rule: string }
}
type Rule = {
  id: string; field: string; explanation: string; reason: string
  status: 'PASS' | 'FAIL' | 'UNKNOWN'
  applicability: 'APPLICABLE' | 'NOT_APPLICABLE' | 'UNRESOLVED' | 'UNVERIFIED' | 'CONFLICT'
  evidence: Citation[]; originalCondition: string | string[]; originalContext?: string
  operator?: 'IN' | 'MIN' | 'MAX' | 'EQUALS'; expected?: unknown; actual?: unknown
  unverifiedEvidence?: Citation[]
  [ruleMetadata: string]: unknown
}
type Question = {
  field: string; type: 'COUNTRY_CODE' | 'BOOLEAN' | 'SELECT' | 'PROJECT_FIELD'
  prompt: string; profileField?: keyof EligibilityProfile; options?: string[]; ruleIds: string[]
}
type FundingEvaluation = {
  id: string; projectId: string; runId: string; callId: string; programKey: string
  program: { id: string; name: string; organization: string; officialUrl: string | null; sourceQuality: 'OFFICIAL' | 'DEMO' }
  cycle: string | null; demo: boolean; callStatus: CallStatus; eligibility: Eligibility
  score: number | null; evaluatedAt: string; rulesetComplete: boolean; explanation: string
  archive?: { capturedAt: string; scenario: 'ORIGINAL' | 'HYPOTHETICAL_ANSWERS' }
  rulesVersion: string; scoringVersion: string; scoreBreakdown: Record<string, unknown>
  rules: Rule[]; verifiedRules: Rule[]; failedRules: Rule[]
  missingInformation: string[]; questions?: Question[]; reviewBlockers?: string[]
  evidenceGaps: Array<{ code: string; ruleId?: string; sourceUrl?: string; documentApplicability?: Edition }>
  recommendedActions: Array<{ action: string; field?: string; ruleId?: string }>
  observedFundingFacts: Array<{ field: string; value: unknown; evidence: Citation[] }>
  evidence: Record<string, Citation[]>
}
type DocumentReport = {
  requestedUrl: string; finalUrl?: string; programKey?: string | null; sourceRegistryId: string
  status: 'COLLECTED' | 'DUPLICATE' | 'FAILED'; sha256?: string; retrievedAt?: string
  applicability?: Edition; error?: { code: string; message: string }
  [sourceMetadata: string]: unknown
}
```

Les dates sont au format ISO 8601. L’identifiant public de recherche et
`reuseRunId` sont des UUIDv4. `engineRunId` est une provenance interne qui peut se
répéter entre réévaluations. `program.id` est la clé stable du registre, par
exemple `idfa:ibf-europe`. `callId` identifie un cycle canonique dans cette base.
L’`id` d’une évaluation sert à l’URL de détail. Les identifiants d’une base de
démonstration changent à chaque import.

Pendant une recherche, interroger l’état toutes les deux à cinq secondes.
`PARTIAL_SUCCESS` est un état final qui peut contenir des résultats vérifiés
exploitables. Une actualisation `FAILED` laisse les évaluations précédentes
consultables. Une réévaluation couvre les programmes de l’analyse d’origine,
utilise le film enregistré et le profil fourni, revérifie les fenêtres des
documents et n’appelle ni la recherche web ni le modèle. Ne fournir que les
réponses confirmées pour cette soumission. Une réévaluation ne prolonge pas la
validité des documents d’origine.

Afficher séparément le statut de l’appel et l’éligibilité. Un score nul reste un
score absent. Montrer l’extrait exact, l’URL officielle, la page ou la section,
l’édition et la date de vérification. Distinguer les observations `UNVERIFIED` des
preuves qui soutiennent une règle vérifiée. Utiliser `profileField` pour envoyer
les réponses du profil et la fiche du projet pour les questions `PROJECT_FIELD`.
Une évaluation ancienne sans tableau `questions` peut être traitée comme vide. Les
blocages de preuve, comme une édition inconnue ou un inventaire incomplet,
demandent une revue des sources.

## Erreurs et déploiement

- `400` pour un identifiant, une clé d’idempotence ou un corps mal formés. Un
  profil ou un identifiant de réutilisation invalide renvoie
  `invalid_funding_eligibility_profile`.
- `403` pour un hôte, une origine ou des en-têtes relayés non autorisés, ou un
  `x-cine-write-token` configuré invalide.
- `404` pour un projet, une recherche, une évaluation ou une analyse source
  inconnus dans le projet demandé.
- `409 funding_evidence_unavailable` si l’analyse source n’a pas d’instantané
  exploitable ; `409 funding_evidence_stale` si les preuves collectées dépassent
  la fenêtre de réutilisation. Lancer alors explicitement une nouvelle recherche
  avec les services locaux disponibles.
- `409 { "error": "funding_run_already_active", "runId": "…" }` pour une autre clé
  pendant une recherche active : suivre cette recherche. La clé d’origine rejoue
  son résultat, et une requête sans clé réutilise la recherche active. Utiliser
  une nouvelle clé pour un nouveau jeu de réponses après la fin.
- `503` si la file SQLite bornée est pleine ou occupée : réessayer la même clé
  avec un délai. Les échecs sont renvoyés par GET avec `status: FAILED` et un
  `errorCode`. Le worker retente déjà les états internes « moteur occupé » ou
  « analyse expirée » dans la limite de ses tentatives.

Ces routes n’acceptent que la boucle locale. Un navigateur sur une autre origine,
y compris un autre port local, ne peut pas les appeler directement : passer par
du code serveur de confiance sur la même machine ou par des requêtes de même
origine. Garder le jeton facultatif côté serveur. Il n’existe ni identité
multi-utilisateur ni contrôle de propriété des projets. Un seul processus d’API
évite les conflits SQLite. Une nouvelle recherche peut durer plusieurs minutes et
exige les services locaux ; les lectures et la réévaluation de preuves récentes
restent disponibles quand ces services sont arrêtés.
