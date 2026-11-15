# Évaluation de l’éligibilité aux financements

Le service interne évalue des preuves officielles déjà collectées. La requête
reste dans le service : l’évaluation n’appelle ni Ollama, ni SearXNG, ni les
sites sources.

## Contrat HTTP

Appeler `POST /research/funding/analyze` avec le profil de recherche habituel,
puis transmettre le `runId` retourné à `POST /research/funding/evaluate`. Le champ
facultatif `programKey` sélectionne une seule opportunité de l’analyse.

```json
{
  "runId": "69d5db85-f3ab-4cae-9534-3dbdf843aee5",
  "programKey": "eacea:tv-online-documentary",
  "project": {
    "format": "DOCUMENTARY",
    "stage": "DEVELOPMENT",
    "projectCountry": "TN",
    "runtimeMinutes": 72,
    "budget": { "amount": 120000, "currency": "EUR" }
  }
}
```

L’identifiant d’analyse ci-dessus est un exemple. Le service conserve en mémoire
jusqu’à huit analyses pendant 30 minutes ; un redémarrage les efface. Une analyse
absente ou expirée renvoie `404 FUNDING_RUN_NOT_FOUND`. Un programme inconnu dans
une analyse conservée renvoie `404 FUNDING_PROGRAM_NOT_FOUND`. Une requête
invalide renvoie `400 INVALID_FUNDING_EVALUATION`. L’appelant fournit les données
du projet et l’identifiant d’analyse ; le service charge lui-même les règles et
les preuves depuis son registre et l’analyse conservée.

Normaliser les pays et nationalités en codes ISO à deux lettres dans le backend
appelant. Distinguer le pays du projet, le pays du candidat, la nationalité et la
résidence du réalisateur et du producteur. Exprimer le budget avec un montant et
une devise explicites. `runtimeMinutes` est la durée totale de l’œuvre soumise,
épisodes compris lorsque la règle vise une série. `primaryExploitation` désigne
la destination principale prévue. Pour les conditions booléennes revues dans
`productionRequirements`, `distributionRequirements` ou `mandatoryRestrictions`,
n’envoyer `true` ou `false` que si les données du projet l’établissent. Sinon,
omettre le champ ou utiliser `null`.

La réponse contient `evaluations`, `ranking` et `evaluatedAt`. Chaque évaluation
comprend :

- `eligibility` et, indépendamment, le `callStatus` issu de l’analyse ;
- les `rules` avec `PASS`, `FAIL` ou `UNKNOWN`, leur applicabilité, les valeurs
  attendues et constatées, la formulation d’origine, les explications et les
  citations. Une règle définitive cite l’URL source, la page, la date de collecte,
  le cycle, l’édition et l’empreinte du document ;
- `missingInformation`, `evidenceGaps`, `recommendedActions` et les observations
  de financement non confirmées ;
- la version de notation et les dimensions séparées de pertinence, d’adéquation
  financière, de préparation du dossier et de confiance dans les preuves. Le score
  pondéré n’utilise que les dimensions observées. Une opportunité non résolue ou
  inéligible a un score nul, de même qu’une opportunité éligible sans dimension
  d’adéquation observée. Le classement ne retient que les opportunités éligibles
  et privilégie la disponibilité de l’appel avant le score.

## Revue des règles

La politique revue est définie dans le code. Chaque règle obligatoire est liée à
son programme, son cycle, son édition et au passage exact qui la justifie. Une
revue de PDF fixe l’empreinte SHA-256 du document brut. Pour une annonce HTML
dynamique, une revue explicite peut fixer l’empreinte des sections retenues, dans
l’ordre ; toute modification de ces sections exige une nouvelle revue. Les preuves
conservent l’empreinte du document collecté. Chaque règle s’appuie sur
`currentFacts` et sur une observation qui établit la condition précise. Un
inventaire obligatoire n’est déclaré complet qu’après la revue de toutes les
exigences officielles applicables. Les éditions inconnues, contradictoires ou
historiques restent dans les lacunes de preuve. Les exigences dépendant d’un
contexte ne sont évaluées que lorsque ce contexte est établi.

La politique EACEA couvre la partie vérifiée du volet documentaire. Un candidat
qui confirme le statut de documentaire de création, l’activité de production et
une exploitation télévisée ou en ligne peut être comparé au seuil de 50 minutes.
Les autres exigences obligatoires restent à vérifier.

IBF Classic et IBF Europe ont des identités de programme distinctes. L’annonce
IBF Europe de janvier 2027 impose la post-production pour cette session. Déclarer
un stade plus avancé laisse encore à vérifier la fenêtre « du montage au premier
montage » et les autres conditions obligatoires. Les observations Sundance, CNC
et IDFA Classic nécessitent toujours la revue d’un appel ou d’une édition en
cours. Le règlement général de l’OIF, la liste de pays IBF Europe et le fonds
bilatéral franco-tunisien clos sont enregistrés à part des appels actifs.

## Durée d’extraction

Le service met en cache pendant 30 minutes, dans le même processus, les
extractions informatives validées par le schéma. La clé comprend l’URL officielle,
l’empreinte SHA-256, la page, le texte exact et le contexte d’extraction. La
collecte et le contrôle de l’édition en cours sont toujours exécutés. Une
observation réutilisée garde son `extractedAt` initial et reçoit un nouveau
`verifiedAt`. Une extraction vide ou en échec est relancée. Les diagnostics
indiquent les durées de recherche, de collecte et d’inférence, le nombre de
requêtes au modèle, les réutilisations du cache et les programmes candidats.

`npm run validate:live -w @cine/intelligence -- --compare-cache` compare deux
passages sur le même processus. Le rapport JSON contient les contrôles littéraux
des citations et les évaluations déterministes du projet pour chaque passage.

## Persistance côté backend

NestJS lance une recherche durable à partir d’un projet existant. SQLite conserve
l’évaluation, la version des règles et l’instantané immuable des preuves par
analyse et par cycle canonique de programme. L’API expose l’éligibilité à trois
états, le statut d’appel séparé et le score facultatif. Voir le
[guide de l’API Financements](../../apps/api/FUNDING.md).

Les champs historiques `Match.eligible` et `Match.score` servent toujours les
correspondances de l’ancien catalogue. Les financements officiels utilisent les
routes d’évaluation dédiées.
