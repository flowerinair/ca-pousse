# DATA_SOURCES.md — Vérification des sources de données

*Vérification faite le 3 décembre 2026, en lisant les pages officielles (licence, accès, limites).*

> **Comment lire ce document.** Pour chaque source : à quoi elle sert dans l'appli, comment on y accède, sa licence, si un usage commercial est permis, ses limites, et mon verdict.
> Légende : ✅ vérifié sur la page officielle · ⚠️ point à surveiller · 🔎 non confirmé (je le testerai par un vrai appel au début de la phase 1).
>
> Limite honnête : mon environnement de travail n'a pas pu appeler les API directement (réseau bloqué). J'ai donc lu les pages officielles, mais je n'ai pas encore fait d'appels réels. Le tout premier travail de la phase 1 sera un script `pipeline/check_sources.py` qui appelle chaque API et confirme les variables disponibles.

---

## Tableau de synthèse

| Source | Sert à | Licence | Commercial ? | Accès | Verdict |
|---|---|---|---|---|---|
| Open-Meteo (prévisions + historique) | Météo de la zone : 30 jours passés + 7 jours à venir | CC BY 4.0 (données) | ❌ gratuit seulement si non commercial ; payant sinon | API sans clé | ✅ **Choix n°1 pour l'appli** |
| Météo-France (API publiques) | Alternative / contrôle, stations | Données publiques gratuites depuis 2024 | ✅ (réutilisation gratuite) | API avec compte | ⚠️ Plan B, plus complexe |
| ERA5 (Copernicus) | Calibration du modèle (météo passée de chaque observation) | Licence Copernicus | ✅ | Téléchargement avec compte | ✅ Recommandé pour le pipeline |
| BD Forêt V2 (IGN) | Essence d'arbre dominante | Licence Ouverte 2.0 | ✅ | Téléchargement par département | ✅ Base de l'habitat |
| BD Forêt V3 bêta (IGN, juin 2026) | Essences plus fines (35 classes, dès 0,5 ha) | Licence Ouverte 2.0 | ✅ | WMS (images) seulement | ⚠️ À surveiller, pas encore exploitable |
| Masque Forêt V1 (IGN) | Où est la forêt *aujourd'hui* (coupes) | Licence Ouverte 2.0 | ✅ | WFS / WMS / WMTS | ✅ |
| BD Forêts anciennes (IGN) | Hypothèse « forêt ancienne = plus de champignons » | Licence Ouverte 2.0 | ✅ | WMS/WMTS listés ; vecteur 🔎 | ⚠️ Phase 2 (test statistique) |
| OpenStreetMap | Compléments (lisières, chemins, parkings) | ODbL | ✅ avec attribution et partage à l'identique des bases dérivées | Extraits Geofabrik | ✅ |
| RGE ALTI (IGN) | Altitude, pente, exposition | Licence Ouverte 2.0 | ✅ | Téléchargement (1 m / 5 m) ; API 5 req/s | ✅ |
| Carte géologique BRGM 1/50 000 (BD Charm-50) | Sol calcaire ou siliceux | ⚠️ « non spécifiée » sur data.gouv | 🔎 | Shapefile par département | ⚠️ Utilisable perso, licence à clarifier |
| SoilGrids (ISRIC) | pH du sol | CC BY 4.0 | ✅ | Rasters (WCS/WebDAV) ; API REST en pause | ✅ via rasters, poids faible |
| GBIF | Observations datées et localisées | CC0 / CC BY / CC BY-NC selon le jeu | ⚠️ seulement CC0 + CC BY | API + téléchargements (compte) | ✅ **Source principale d'observations** |
| iNaturalist | Observations | CC0 / CC BY / CC BY-NC selon l'auteur | ⚠️ idem | API 60 req/min | ✅ via GBIF, pas en direct |
| INPN / OpenObs | Observations françaises (SINP) | 🔎 | 🔎 | Portail web | ⚠️ Sites MNHN perturbés (cyberattaque) |
| ONF — Forêts publiques | Forêt domaniale / communale / privée | Licence Ouverte 2.0 | ✅ | WFS / WMS | ✅ Phase 3 |
| INPN — Espaces protégés | Réserves, parcs, etc. | Ouverte (« Other ») | ✅ | Fichiers | ⚠️ Phase 3, accès perturbé |
| Plan IGN / fond topo (Géoplateforme) | Fond de carte topographique | Licence Ouverte 2.0 | ✅ | WMTS sans clé | 🔎 conditions de téléchargement hors-ligne à vérifier |

---

## 1. Météo

### Open-Meteo ✅ (choix recommandé pour l'appli)
- **Licence des données** : CC BY 4.0 → il faut afficher « Données météo : Open-Meteo.com » dans l'appli. ✅
- **Gratuit uniquement pour un usage non commercial.** Leur définition : une appli privée ou associative **sans abonnement ni publicité** est non commerciale ; une appli avec abonnement **ou publicité** est commerciale. ✅
- **Limites gratuites** : moins de 600 appels/minute, 5 000/heure, 10 000/jour, 300 000/mois, **par adresse IP**. ✅ Comme chaque téléphone appelle avec sa propre IP, c'est très large pour nous.
- **Pas de clé** pour l'offre gratuite. ✅
- **Offres payantes** (si un jour publication commerciale) : Standard 1 M appels/mois, Professional 5 M, Enterprise. ⚠️ **L'historique (« Historical Weather API ») exige l'offre Professional pour un usage commercial.** Les prix n'apparaissaient pas dans le texte de la page : à relire si on vise le commercial.
- **Modèles Météo-France via Open-Meteo** : AROME France (2,5 km, 2 jours), AROME HD (1,5 km, 2 jours), ARPEGE Europe (11 km, 4 jours). ✅ Pour aller jusqu'à **J+7**, il faut le mode « meilleur modèle » d'Open-Meteo qui enchaîne sur des modèles globaux (ECMWF, ICON…). 🔎
- **Variables** : pluie, température de l'air, humidité, vent, rafales, évapotranspiration ET₀ (FAO-56) ✅. **Température et humidité du sol** : absentes des modèles Météo-France ; disponibles dans les modèles globaux de l'API générale 🔎 (je le confirmerai par un appel réel).
- **Ce qui répond à ta demande « météo de la zone sélectionnée, avec les jours d'avant »** : l'API de prévision accepte un paramètre `past_days` qui renvoie, **en un seul appel**, les jours passés (jusqu'à 92) + les prévisions. On demandera 30 jours passés + 8 jours à venir pour chaque maille météo de la zone. 🔎 (paramètre connu, à confirmer en test)

### Météo-France (API publiques) ⚠️ plan B
- Depuis le 1er janvier 2024, toutes les données publiques de Météo-France sont **gratuites et réutilisables**, y compris par API (observations, climatologie, radar, modèles AROME/ARPEGE). ✅
- API listées : vigilance, observations, climatologie, AROME, ARPEGE, prévision immédiate, radar. Badge « ouvert avec un compte » → **inscription et clé nécessaires**. ✅
- Limites d'appels et licence exacte : non indiquées sur les pages lues. 🔎
- Inconvénients pour nous : fichiers de grilles (GRIB2/GeoTIFF) lourds à traiter **sur un téléphone**, prévision limitée à 2 jours (AROME) ou 4 jours (ARPEGE), clé à protéger → il faudrait un petit serveur. **Intéressant si on publie l'appli commercialement** (gratuit même en commercial), à reconsidérer à ce moment-là.

### ERA5 / ERA5-Land (Copernicus) ✅ pour la calibration
- Réanalyse météo depuis 1940, sol compris. Licence Copernicus qui autorise l'usage commercial. Téléchargement avec compte gratuit. 🔎 (non relu cette fois ; connu)
- Intérêt : pour calibrer le modèle il faut la météo des 30 jours avant **des milliers** d'observations. Faire ça avec ERA5 dans le pipeline évite de dépendre de l'historique Open-Meteo (payant en commercial).

---

## 2. Forêts et essences

### BD Forêt V2 (IGN) ✅
- Essence dominante par peuplement, polygones dès **0,5 ha**, données **2007–2018** selon les départements. Licence Ouverte 2.0. ✅
- ⚠️ Ancienneté : 8 à 19 ans. Une forêt coupée depuis apparaît encore → d'où le Masque Forêt.

### BD Forêt V3 — jeu test bêta (juin 2026) ⚠️
- 35 classes (8 essences ou mélanges de plus que la V2), essences distinguées dès 0,5 ha (2 ha en V2), basée sur le Masque Forêt et les photos aériennes récentes. Licence Ouverte. ✅
- **Pour l'instant seulement en WMS (images), pas en données vectorielles.** L'IGN vise la France entière « en un an ». Aucune date de sortie nationale. ✅
- Décision : on code le pipeline pour qu'il puisse passer de la V2 à la V3 sans tout réécrire.

### Masque Forêt V1 (IGN) ✅
- Où se trouve la forêt, produit par IA sur les photos aériennes **2021–2023**, mis à jour le 17/11/2026. Signale aussi forêts urbaines et usages agricoles. WFS / WMS / WMTS, Licence Ouverte 2.0. ✅
- Usage : on garde un polygone BD Forêt seulement s'il est encore boisé dans le Masque Forêt (repérage des coupes).

### BD Forêts anciennes (IGN) ⚠️
- France métropolitaine, classes « forêt ancienne / récente / disparue » (croisement carte d'état-major ~1850 et BD Forêt V2). Licence Ouverte. ✅
- Seuls des flux images (WMS/WMTS) sont listés ; téléchargement vecteur 🔎. Testé en phase 2 comme variable statistique (ton hypothèse est plausible, on la mesurera).

### OpenStreetMap ✅
- Licence ODbL : attribution « © contributeurs OpenStreetMap » et, si on redistribue une base dérivée, la partager sous la même licence. Extraits régionaux sur Geofabrik.

---

## 3. Relief — RGE ALTI (IGN) ✅
- Modèle de terrain aux pas de **1 m et 5 m**, issu du LiDAR, toute la France sauf Polynésie, Nouvelle-Calédonie, Wallis. Licence Ouverte 2.0. Mises à jour arrêtées en 2024 (remplacement par le LiDAR HD à venir). ✅
- API de calcul d'altitude (Géoplateforme) : ouverte, sans clé, **5 requêtes/seconde par IP**. ✅ On n'en a pas besoin en direct : le pipeline télécharge le MNT et calcule pente et exposition une fois pour toutes.

---

## 4. Sol

### Carte géologique BRGM 1/50 000 harmonisée (BD Charm-50) ⚠️
- Shapefiles par département, France métropolitaine, mise à jour 30/10/2026. ✅
- **Licence affichée « non spécifiée »** sur data.gouv ; usages mentionnés « scientifique, technique et pédagogique ». ⚠️ Pour un usage personnel aucun problème ; avant une publication, il faudra écrire au BRGM.
- Travail à prévoir : traduire les codes de roches en « calcaire / siliceux / mixte » (table de correspondance dans le JSON, modifiable).

### SoilGrids (ISRIC) ✅ via rasters
- Licence **CC BY 4.0**. ✅
- **L'API REST est « temporairement en pause »** selon la FAQ (et limitée à 5 appels/minute quand elle marche). ✅ Tu avais raison : on télécharge les rasters (WCS pour découper juste notre zone). ✅
- Résolution 250 m 🔎 et valeurs modélisées : le pH sera une **variable de faible poids**, la géologie BRGM étant plus fiable pour calcaire/siliceux.

---

## 5. Observations de champignons

### GBIF ✅ (source principale)
- Chaque jeu de données porte sa licence : **CC0**, **CC BY** ou **CC BY-NC** (non commercial). ✅
- Téléchargements en masse : **compte GBIF obligatoire**, résultat livré par lien, avec un **DOI à citer**. Formats CSV simple ou Darwin Core. ✅
- Filtrage par licence dans la requête de téléchargement : non vu dans la doc lue 🔎. Sinon on filtre après coup (le champ licence est présent pour chaque enregistrement).
- Les observations iNaturalist « niveau recherche » sont déjà dans GBIF (mises à jour chaque semaine). ✅
- ⚠️ Imprécision : on garde le champ `coordinateUncertaintyInMeters` et on écarte les points trop flous (> 1 km) pour la calibration.

### iNaturalist ✅ via GBIF
- API limitée : idéalement ≤ **60 requêtes/minute** (blocage possible sans préavis), et elle est « faite pour développer des applis, pas pour aspirer des données ». Ils recommandent eux-mêmes l'export GBIF. ✅ → On passe par GBIF.
- Les espèces sensibles et certaines observations ont des coordonnées volontairement floutées. 🔎

### INPN / OpenObs ⚠️
- Portail national des observations (SINP), consultation et téléchargement en ligne. ✅
- API, licence et précision des coordonnées : non indiquées sur la page. 🔎
- ⚠️ **Des sites du MNHN sont inaccessibles « pour une durée indéterminée » suite à une cyberattaque.** On ne bâtit pas le MVP dessus ; bonus si l'accès revient.

### Licences — règle simple
- **Usage perso** : on peut tout utiliser (CC0, CC BY, CC BY-NC) en citant les sources.
- **Publication commerciale** (pub ou abonnement) : on n'utilise que CC0 + CC BY. Le pipeline aura une option `--commercial` qui fait ce tri automatiquement.
- L'appli **n'affiche jamais les points d'observation individuels**, seulement des zones (respect de la vie privée des observateurs et pas de fausse précision).

---

## 6. Réglementation (phase 3)
- **ONF — Forêts publiques** : Licence Ouverte 2.0, WFS/WMS, mis à jour le 24/11/2026. Qualité de documentation faible (44 %). ✅
- **INPN — Espaces protégés** : licence ouverte, 91 fichiers, pas d'API, accès perturbé par la cyberattaque (page de secours PatriNat). ✅
- Rappel : une forêt « non publique » dans ces données n'est pas forcément privée (données incomplètes) → l'appli dira « à vérifier ».

---

## 7. Fond de carte topographique
- **Plan IGN / cartes IGN via la Géoplateforme** : Licence Ouverte, flux WMTS sans clé 🔎 (conditions de téléchargement massif pour le hors-ligne à relire en phase 2).
- Alternative : générer nous-mêmes un fond simple (relief ombré du RGE ALTI + OSM) en PMTiles, ce qui garantit le hors-ligne.

---

## Attributions à afficher dans l'appli (écran « À propos »)
Open-Meteo.com (CC BY 4.0) · IGN – BD Forêt, Masque Forêt, RGE ALTI (Licence Ouverte 2.0) · BRGM · ISRIC SoilGrids (CC BY 4.0) · GBIF.org (DOI du téléchargement) et les jeux de données sources · © contributeurs OpenStreetMap (ODbL) · ONF, INPN (phase 3).

## Pages consultées
- https://open-meteo.com/en/terms · https://open-meteo.com/en/pricing · https://open-meteo.com/en/docs/meteofrance-api
- https://www.data.gouv.fr/organizations/meteo-france/dataservices · https://www.ecologie.gouv.fr/ouverture-des-donnees-publiques-du-ministere-au-1er-janvier-2024-toutes-donnees-publiques-meteo
- https://www.data.gouv.fr/datasets/bd-foret-version-2 · https://www.data.gouv.fr/datasets/masque-foret · https://www.data.gouv.fr/datasets/68116964c79f974257622e2e · https://www.data.gouv.fr/datasets/jeu-de-donnees-test-bd-foret-v3-juin-2026-beta
- https://www.data.gouv.fr/datasets/rge-alti-r · https://www.data.gouv.fr/dataservices/api-geoplateforme-calcul-altimetrique
- https://www.data.gouv.fr/datasets/66631d4a67b5b112fafd0f8a · https://docs.isric.org/globaldata/soilgrids/SoilGrids_faqs_02.html · https://rest.isric.org/
- https://cdn.gbif.org/terms · https://techdocs.gbif.org/en/data-use/api-downloads · https://chile.inaturalist.org/pages/developers
- https://inpn.mnhn.fr/programme/donnees-observations-especes/references/openobs?lg=en · https://www.data.gouv.fr/datasets/forets-publiques-diffusion-publique · https://www.data.gouv.fr/datasets/inpn-donnees-du-programme-espaces-proteges/reuses_and_dataservices
