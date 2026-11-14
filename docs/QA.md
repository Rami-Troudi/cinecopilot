# Vérification du frontend — 14 novembre 2026

## Résultat

Frontend de démonstration implémenté dans le dépôt existant, sans modification des services backend. Le dashboard suit la structure de la référence et les pages secondaires utilisent les mêmes composants, polices et couleurs.

## Vérification finale Agora avant publication

La plateforme est renommée Agora. Le nouveau logo conserve sa géométrie : symbole crème `#F7F2E8`, accent rouge `#A9272F`, fond transparent sur une sidebar uniforme `#55483D`. Le soulignement rouge du titre a été retiré. Le rendu desktop/mobile et les valeurs RGBA du logo ont été vérifiés dans Chromium.

Contrôles relancés sur la version à publier : 10 tests Playwright réussis, build de production réussi, lint sans erreur avec le même avertissement préexistant. Les tests et scripts de capture utilisent `localhost` pour respecter le contrôle d’origine du serveur Next.js de développement.

## Vérifications réellement exécutées

| Vérification | Résultat |
|---|---|
| `npm test` | 10 tests Playwright réussis |
| `node scripts/audit.mjs` | 48 combinaisons route/largeur réussies |
| `npm run build:web` | Build de production réussi ; routes statiques générées |
| `npm run check` | Contrats, moteur cartographique, API, service intelligence et frontend vérifiés |
| `npm run lint` | 0 erreur ; 1 avertissement préexistant dans `components/film-map.tsx:536` |
| `git diff --check` | Réussi |
| Capture finale 1536 × 1024 | 0 erreur console, 0 image manquante, 0 débordement horizontal |

Le contrôle global initial échouait car le client Prisma du dépôt n’avait pas été généré. `npm run prisma:generate -w @cine/api` a résolu ce problème sans migration ni écriture en base de données.

L’avertissement lint restant concerne la dépendance `selectWithin` d’un effet React dans l’ancien composant cartographique conservé. Il n’est pas utilisé par les nouvelles pages de démonstration.

## Parcours testés

1. Dashboard sans API et ouverture de la checklist de candidature.
2. Favoris et projet édité conservés après rechargement.
3. Envoi par Entrée et persistance de la conversation simulée.
4. Navigation mobile sans débordement.
5. Recherches successives depuis le header.
6. Checklist conservée lors du changement de projet.
7. Fermeture du menu mobile par Échap et restitution du focus.
8. Recherche par sigle CNCI et provenance explicitement non vérifiée.
9. Timeline festivals et sélection géographique de Korba, coordonnées vérifiées.
10. Récupération correcte après corruption du stockage local.

Audit des huit routes principales aux largeurs 1536, 1280, 768, 390, 375 et 430 px : réponses HTTP 200, absence de débordement horizontal, d’images cassées, d’erreurs JavaScript et d’appels au backend localhost:3001.

## Comparaison visuelle

Deux passes de captures desktop et mobile, plus inspection des versions 1280 et 768 px. Ajustements après la première passe : densité verticale, navigation, hauteur des financements, rendu du drapeau, étiquettes cartographiques et comportement du menu mobile.

Mesures finales à 1536 × 1024 :
- Sidebar : largeur 230 px.
- Bandeau projet : y = 80 px, hauteur 152 px.
- Carte centrale : x = 248 px, y = 247 px, largeur 826,6 px, hauteur 494 px.
- Copilote : x = 1086,6 px, y = 247 px, largeur 444,4 px, hauteur 412 px.
- Stratégie festivals : y = 671 px, hauteur 334 px.
- Bloc inférieur : y = 753 px, hauteur 254 px.

Les captures sont disponibles dans `artifacts/dashboard-desktop.png`, `dashboard-mobile.png`, `dashboard-1280.png` et `dashboard-768.png`. Les résultats détaillés de l’audit figurent dans `artifacts/audit.json`.

## Différences résiduelles et limites

- Les photographies originales de la maquette n’étant pas fournies comme assets, des photographies alternatives sous licence sont utilisées. Le bandeau présente le ribat de Sousse ; le décor de cinéma diffère de la caméra et de la bobine de la référence.
- Les polices et icônes sont de vraies ressources Inter, Playfair Display et Lucide, proches de la référence mais sans garantie d’identité pixel à pixel.
- Les mentions de démonstration et l’attribution OpenStreetMap sont ajoutées pour éviter toute confusion.
- Les programmes, scores, montants, dates, profils et KPI sont illustratifs, non vérifiés. Les quatre KPI reproduisent les valeurs de la maquette et ne sont pas recalculés depuis les quatre programmes d’exemple.
- Le chat est simulé via un service interchangeable. Aucun modèle IA local ou externe n’est exécuté.
- Les candidatures, notifications et profils sont des workflows locaux. Aucun document n’est téléversé, aucune candidature et aucun message ne sont envoyés.
- Le stockage local conserve projets, favoris, conversations et statuts documentaires. Il ne constitue pas un stockage sécurisé de documents confidentiels.
- Les sélections de festivals, contacts et repérages sont temporaires.
- Le fond de carte dépend d’OpenStreetMap ; la liste des lieux reste utilisable si les tuiles ne sont pas disponibles.
- L’analyse Script → Location, l’authentification, la veille automatique et les services réels restent à connecter.
