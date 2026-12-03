# MODEL_REPORT — calibration du score « Ça pousse »

Généré automatiquement le 2026-12-03 par `pipeline/champi_pipeline/calibrate_fit.py` (workflow GitHub « Calibrer le score »).

## En bref

- **1367 observations** des espèces suivies et **1500 observations d'autres champignons** (France, 2012–2025, position à 1 km près, datées au jour), source GBIF.
- Pour chacune : la météo des 30 jours d'avant (Open-Meteo, archives ERA5) et l'habitat de notre carte 100 m.
- Question posée : le score classe-t-il mieux les observations **de l'espèce** que celles des **autres champignons** ? Les deux sont faites par des gens qui cherchent des champignons, donc on mesure ce que le score ajoute au simple « on sort quand c'est la saison ».
- Résultat global (validation croisée par blocs de 50 km) : AUC du score actuel **0.78**, du score recalibré **0.78** (0,5 = hasard, 1 = parfait).
- Décision : **score actuel conservé** (le gain de la recalibration est inférieur à 0,01 d'AUC ou incohérent).

## Résultats par espèce (AUC)

| Espèce | Obs. | Habitat | Saison | Météo | Saison × météo | Score complet | Obs. avec habitat | Obs. en forêt |
|---|---|---|---|---|---|---|---|---|
| boletus_aereus | 93 | 0.68 | 0.66 | 0.81 | 0.77 | **0.72** | 99% | 0.67 |
| boletus_edulis | 150 | 0.60 | 0.74 | 0.73 | 0.75 | **0.71** | 99% | 0.76 |
| boletus_pinophilus | 14 | trop peu d'observations | | | | | | |
| boletus_reticulatus | 125 | 0.56 | 0.75 | 0.78 | 0.79 | **0.65** | 100% | 0.67 |
| cantharellus_cibarius | 149 | 0.60 | 0.70 | 0.72 | 0.72 | **0.69** | 99% | 0.75 |
| craterellus_cornucopioides | 139 | 0.66 | 0.61 | 0.68 | 0.68 | **0.71** | 100% | 0.85 |
| craterellus_tubaeformis | 145 | 0.65 | 0.73 | 0.67 | 0.78 | **0.73** | 100% | 0.90 |
| hydnum_repandum | 143 | 0.63 | 0.66 | 0.62 | 0.65 | **0.71** | 100% | 0.89 |
| lactarius_deliciosus | 105 | 0.66 | 0.66 | 0.62 | 0.66 | **0.67** | 99% | 0.72 |
| lactarius_sanguifluus | 34 | 0.72 | 0.71 | 0.53 | 0.65 | **0.73** | 100% | 0.68 |
| macrolepiota_procera | 150 | 0.55 | 0.72 | 0.78 | 0.77 | **0.76** | 99% | 0.52 |
| morchella_spp | 120 | 0.62 | 0.92 | 0.66 | 0.92 | **0.86** | 100% | 0.55 |

Lecture : au-dessus de 0,7 le facteur sépare bien l'espèce des autres champignons ; vers 0,5 il n'apporte rien **dans cette comparaison**. La météo est attendue proche de 0,5 : les autres champignons poussent aussi après la pluie. Elle est utile pour dire *quand* sortir, pas *quelle* espèce.

## Météo médiane avant les observations

| Groupe | Pluie 15 j (mm) | Pluie 30 j (mm) | Jours depuis la dernière bonne pluie | Température du sol (°C) |
|---|---|---|---|---|
| boletus_aereus | 42.40 | 93.10 | 9.00 | 17.70 |
| boletus_edulis | 46.60 | 97.20 | 7.00 | 14.60 |
| boletus_pinophilus | 49.95 | 95.40 | 7.50 | 13.55 |
| boletus_reticulatus | 40.70 | 90.60 | 10.00 | 17.10 |
| cantharellus_cibarius | 49.60 | 94.90 | 6.00 | 16.90 |
| craterellus_cornucopioides | 50.60 | 106.50 | 8.00 | 13.60 |
| craterellus_tubaeformis | 54.00 | 107.90 | 7.00 | 11.40 |
| hydnum_repandum | 42.20 | 91.90 | 7.00 | 12.70 |
| lactarius_deliciosus | 53.90 | 106.20 | 8.00 | 11.20 |
| lactarius_sanguifluus | 48.50 | 107.00 | 4.00 | 11.70 |
| macrolepiota_procera | 46.05 | 90.10 | 10.00 | 16.00 |
| morchella_spp | 46.20 | 92.25 | 8.00 | 9.80 |
| autres champignons | 36.90 | 85.85 | 9.00 | 12.30 |

## Méthode

1. **Observations** (`calibrate_fetch.py`) : API GBIF `occurrence/search`, pays FR, coordonnées sans problème signalé, incertitude ≤ 1 000 m, date au jour, 2012–2025, tirage aléatoire de pages réparti par année. Fond : règne Fungi, mêmes filtres, sans les espèces suivies.
2. **Météo** : API Open-Meteo *archive* (ERA5), point arrondi à 0,1° comme dans l'appli, 30 jours avant l'observation.
3. **Score** (`app/scripts/calib-score.ts`) : le moteur de l'appli lui-même (mêmes fichiers TypeScript), avec la grille d'habitat 100 m du département.
4. **Évaluation et calibration** (`calibrate_fit.py`) : AUC par facteur et pour le score ; régression logistique sur log(habitat), log(saison), log(météo), toutes espèces ensemble, poids égaux par espèce ; validation croisée spatiale (blocs de 0,5°, 5 groupes).

## Limites (à lire)

- Les observations GBIF ne sont pas un inventaire : elles suivent les promeneurs (routes, week-ends, régions actives). Le fond « autres champignons » corrige une partie de ce biais, pas tout.
- Position à 1 km près contre des cases de 100 m : l'habitat d'une observation peut être celui d'une case voisine (bord de forêt, prairie).
- Météo à 10 km et réanalyse ERA5 : les orages locaux sont mal vus.
- Aucune donnée d'absence : on ne peut pas dire « 30 % de chances d'en trouver ». Le score reste un classement relatif, pas une probabilité.
- Forêts anciennes (IGN) : pas encore testées (pas de service de requête par point gratuit et simple) ; pH du sol non utilisé.

## Données et licences

- Licences des observations utilisées : CC BY-NC (1677), CC BY (1085), CC0 (105). Usage d'évaluation non commercial ; aucune observation n'est publiée dans l'appli.
- 68 jeux de données GBIF. Clés taxonomiques : {'boletus_edulis': 5954958, 'boletus_aereus': 8733688, 'boletus_pinophilus': 5954949, 'boletus_reticulatus': 5954691, 'cantharellus_cibarius': 5249504, 'craterellus_tubaeformis': 2554536, 'craterellus_cornucopioides': 2554662, 'hydnum_repandum': 2554716, 'morchella_spp': 2594601, 'lactarius_deliciosus': 5248629, 'lactarius_sanguifluus': 5248648, 'macrolepiota_procera': 8914748}.
- Météo : Open-Meteo.com (CC BY 4.0), réanalyse ERA5 (Copernicus).
- Mois des observations du fond (contrôle) : {1: 7, 2: 266, 3: 67, 4: 121, 5: 12, 6: 26, 7: 88, 8: 226, 9: 109, 10: 561, 11: 12, 12: 5}.

## Ce que la calibration a changé dans l'appli (2026-12-03)

Premier passage : la coulemelle (AUC 0,57) et les morilles (0,65) étaient **moins bien classées avec l'habitat que sans** (saison × météo : 0,77 et 0,92). La moitié de leurs observations sont **hors forêt** (prairies, haies, bords de rivière, vergers), alors que le score mettait 0 hors forêt.
Correction : les cases hors forêt reçoivent l'habitat « terrain découvert » (favorable à 0,8 pour la coulemelle, 0,4 pour les morilles, 0 pour les espèces de forêt).
Second passage (mêmes observations) : coulemelle **0,57 → 0,76**, morilles **0,65 → 0,86**, ensemble **0,777 → 0,784**.

La régression logistique propose des exposants plus faibles (habitat ≈ 0,3, saison ≈ 0,5, météo ≈ 0,3) mais **ne classe pas mieux** en validation croisée (0,783 contre 0,784) : les exposants restent à 1 (`app/src/data/calibration.json`, `adopted: false`). Ils seront adoptés automatiquement si une future calibration montre un gain d'au moins 0,01.

## En mots simples

Si l'on prend au hasard une observation de cèpe et une observation d'un autre champignon, le score de l'appli donne la meilleure note au cèpe environ 7 fois sur 10 (AUC 0,71). Pour les morilles, c'est presque 9 fois sur 10, surtout grâce à la saison. C'est un **classement utile, pas une probabilité** : l'appli ne peut pas dire « 30 % de chances d'en trouver », faute de données d'absence.

## Refaire la calibration

GitHub → Actions → « Calibrer le score » → Run workflow (laisser vide pour de nouvelles observations ; ou mettre le numéro d'une exécution pour réutiliser ses observations). Le rapport s'affiche dans le résumé de l'exécution.
