# Agora — espace de création audiovisuelle

Agora aide une productrice ou un producteur indépendant à préparer un film, du
développement à la diffusion : trouver des financements publics et vérifier
l’éligibilité, construire une stratégie de festivals, repérer des lieux de
tournage en Tunisie et suivre la production. Tout fonctionne sur le poste, en
français, sans service d’IA en ligne.

Le principe central : **le modèle d’IA ne décide jamais de l’éligibilité.** Un
modèle local (Ollama) extrait des faits et doit citer mot pour mot sa source. Des
contrôles déterministes écartent toute citation introuvable ou mal interprétée,
puis des règles revues dans le code rendent la décision. En cas de doute, le
résultat est « À vérifier ».

## Démarrer sous Windows

Prérequis : Node.js 22 ou plus récent. Les services facultatifs s’installent
nativement, sans Docker ni WSL, sur le disque de votre choix (D: par défaut).

```powershell
# 1. Modèle local (facultatif, nécessaire pour l’extraction des règlements)
.\scripts\start-ollama.ps1 -Pull qwen3.5:9b

# 2. Moteur de recherche local (facultatif, élargit la recherche web)
.\scripts\start-searxng.ps1

# 3. Application : interface, API SQLite et service Intelligence
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
.\scripts\start-solution.ps1 -FundingCapture
```

Ouvrir http://127.0.0.1:3031. Le lanceur installe les dépendances manquantes,
compile les services, migre SQLite et écrit les journaux dans `.agora`.
`-FundingCapture` importe la capture officielle de démonstration à la création de
la base ; l’omettre pour un espace vierge. `-SkipBuild` réutilise une compilation
existante. Ports et dossier de données sont paramétrables.

Pour l’interface seule en développement : `npm ci` puis `npm run dev:web`.

### Ouvrir depuis un autre appareil du tailnet

```powershell
tailscale cert --cert-file D:agora-tlsagora.crt --key-file D:agora-tlsagora.key <machine>.<tailnet>.ts.net
node scripts/tailnet-proxy.mjs --cert D:agora-tlsagora.crt --key D:agora-tlsagora.key --host <machine>.<tailnet>.ts.net --bind <IP Tailscale>
```

Le relais HTTPS n’écoute que sur l’adresse Tailscale et ne relaie que l’interface
(port 3000). Il refuse les requêtes d’une autre origine ; l’API et les services
d’IA restent en boucle locale. HTTPS est nécessaire : hors localhost, le navigateur
bloque les fonctions cryptographiques utilisées pour créer projets et contacts.

## Ce que fait Agora

- **Accueil** : une demande en langage courant (lieux, financements, festivals)
  interroge des pages publiques ciblées, Wikipédia pour les lieux et SearXNG s’il
  est configuré. Chaque résultat indique la source, l’extrait et la date de
  lecture. La recherche fonctionne sans modèle ; une source absente réduit la
  couverture et l’interface le signale.
- **Mon projet** : fiche du film (synopsis, équipe, budget, stade, statut de
  première) et dossier de candidature.
- **Financements** : catalogue local avec critères saisis et extraits collectés
  (date de collecte et empreinte SHA-256 conservées), plus l’analyse officielle
  pour le projet de démonstration *Les Voix de Carthage* : recherche durable,
  éligibilité à trois états, citations, questions et réévaluation hors ligne.
- **Festivals & diffusion** : sélection, conflits de première mondiale, liste de
  pièces et brouillon de candidature.
- **Carte de tournage** : fond de carte tunisien hors ligne, repérages, outils de
  mesure et de dessin, vues enregistrées, exports PNG et GeoJSON.
- **Territoire et logistique** : couches GeoJSON importées et distances entre
  repérages et points de service.
- **Production** : affectations, agenda de repérage, tickets, rapports de terrain
  avec relecture et impression en PDF.
- **Équipe** : comptes locaux, invitations à usage unique, rôles et dossiers
  partagés avec contrôle de révision.
- **Réseau professionnel** : contacts, import et export CSV (colonnes Nom,
  Fonction, Organisation, Pays, E-mail, Notes).
- **Veille** : liste de sources surveillées, détection des changements par
  empreinte, historique et nouvelles tentatives.

Les données de l’espace sont enregistrées dans le navigateur. **À propos &
crédits** exporte une sauvegarde JSON complète (projets, catalogue, production,
vues cartographiques, veille) et la restaure sur un autre navigateur. Les
dossiers d’équipe et les financements officiels sont dans SQLite.

## Architecture

| Dossier | Rôle |
| --- | --- |
| `apps/web` | Interface Next.js 16 / React 19, MapLibre ; ses routes API relaient les services locaux. |
| `apps/api` | API NestJS + Prisma/SQLite : file durable de recherches de financement, évaluations immuables, comptes d’équipe. |
| `services/intelligence` | Planification de requêtes, SearXNG, collecteur public (robots.txt, redirections contrôlées, PDF bornés), extraction Ollama validée par Zod, moteur d’éligibilité. |
| `packages/contracts`, `packages/map-engine` | Types partagés et utilitaires cartographiques. |
| `infra/searxng` | Configuration de SearXNG. |
| `tests` | Parcours Playwright ; chaque service a ses tests `node:test`. |

## Modèles locaux

`npm run benchmark -w @cine/intelligence -- <modèle> …` compare des modèles
Ollama sur huit textes de financement annotés (français et anglais) avec des
pièges : budget présenté comme une aide, date d’annonce au lieu d’une échéance,
injection d’instructions, sessions multiples, stades exclus. Les mesures portent
sur les réponses valides, les faits attendus retrouvés, les faits interdits
acceptés malgré les contrôles et la durée. Les résultats détaillés et la
validation sur les sources officielles réelles figurent dans
[docs/MODELES.md](docs/MODELES.md).

Le modèle par défaut est `qwen3.5:9b` (variable `OLLAMA_MODEL`). Il tient sur un
GPU de 8 à 10 Go avec une fenêtre de 8 192 jetons.

## Vérifier

```powershell
npm run prisma:generate -w @cine/api
npm run build
npm run check
npm run lint
npm run test -w @cine/api
npm run test -w @cine/intelligence
node --test apps/web/lib/research-monitor.test.mjs
npx playwright install chromium --only-shell
# Application démarrée sur le port 3000 avec une base neuve :
$env:CINE_FUNDING_E2E = '1'; $env:CINE_TEAM_E2E = '1'
npx playwright test
```

`CINE_FUNDING_LIVE=1` active en plus le parcours de recherche réelle, qui exige
Ollama, SearXNG et le service Intelligence. `npm run validate:live -w
@cine/intelligence` mesure l’extraction sur les sources officielles.

## Documentation

- [Financements dans l’interface](apps/web/FUNDING.md)
- [API Financements](apps/api/FUNDING.md) et [guide d’intégration](apps/api/FUNDING_HANDOFF.md)
- [Évaluation de l’éligibilité](services/intelligence/FUNDING_ELIGIBILITY.md)
- [Comparatif des modèles locaux](docs/MODELES.md)
- [Crédits des images et polices](apps/web/public/assets/ASSETS.md)

## Limites connues

- L’analyse officielle des financements porte sur un seul projet de
  démonstration ; l’extraction générale pour tout projet, les festivals et les
  lieux reste à étendre.
- La veille automatique ne s’exécute que lorsque la page Veille est ouverte.
- Modèle de sécurité local et mono-utilisateur : pas de déploiement réseau sans
  authentification et contrôle de propriété des projets.
- La conformité d’un extrait cité doit toujours être relue par une personne,
  notamment pour les dates, les montants et les exceptions.
