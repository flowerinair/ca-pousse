# Ça Pousse !

Appli web installable (iPhone et Android) qui estime où et quand les champignons ont des chances de pousser, espèce par espèce, à partir de la météo de la zone (30 jours passés + 7 jours à venir), de l'habitat (forêts, sol, relief) et des observations.

> ⚠️ L'appli ne dit jamais qu'un champignon est comestible et ne fait pas d'identification. Le score est une estimation, pas une garantie.

## État : phase 1 (MVP) en ligne — https://flowerinair.github.io/ca-pousse/
- **Accueil « Ça pousse ? »** : pour chaque espèce favorite, indice 0–100 des forêts à moins de 5 km, aujourd'hui → J+7, phrase simple, raisons, confiance.
- **Carte** par espèce, curseur de date, zones de 100 m colorées en 5 classes, fond IGN ; toucher une zone → « Pourquoi ce score ? ».
- **Meilleurs coins** à moins de 2 à 40 km, triés par score puis distance, boutons Google Maps / Plans / Waze.
- **Carnet** privé et chiffré sur le téléphone, enregistrement en 2 touches même sans réseau ; la météo des 30 jours précédents est rattachée au retour du réseau ; export en fichier.
- **Fiches espèces** avec confusions dangereuses et message de sécurité (**brouillon à faire relire par un mycologue**).
- **Sécurité** : position de la voiture, boussole « retour à la voiture », trace GPS (écran allumé), coordonnées en grand, appel 112, rappel chasse.
- **Hors-ligne** : l'appli s'ouvre sans réseau (service worker), avec la dernière météo et les zones de carte déjà vues.
- Données d'habitat : grille 100 m par département (BD Forêt V2, Masque Forêt 2021-2023, RGE ALTI, BRGM), calculée par GitHub Actions (`Calculer l'habitat`) et publiée avec l'appli.
- Limites connues : modèle pas encore calibré (phase 2) ; trace GPS limitée à l'écran allumé sur iPhone (appli web) ; pH du sol non utilisé.

## Structure
```
app/        appli Expo (React Native Web) + TypeScript
  App.tsx               navigation (6 onglets)
  src/screens/          écrans
  src/state/            état partagé, calcul des scores de la carte
  src/engine/           moteur de score (pur TypeScript, testé)
  src/data/species.json paramètres et fiches des espèces
  src/services/         Open-Meteo
  src/components/       carte MapLibre (web)
pipeline/   scripts Python (données d'habitat, calibration)
docs/       PLAN.md, DATA_SOURCES.md
.github/    tests automatiques et publication sur GitHub Pages
```

## Lancer sur un ordinateur
Prérequis : Node.js 22+, Python 3.12+.
```bash
cd app
npm install
npm run web          # ouvre http://localhost:8081
npm test             # tests du moteur, d'Open-Meteo et des règles de sécurité
npm run typecheck
npm run build:web    # version publiable dans app/dist
```
```bash
cd pipeline
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
pytest -q
python -m champi_pipeline.check_sources   # un vrai appel à chaque source de données
```

## Installer sur l'iPhone (une fois l'appli publiée)
1. Ouvrir le lien de l'appli dans **Safari** (pas Chrome).
2. Bouton **Partager** (carré avec une flèche) → **Sur l'écran d'accueil** → **Ajouter**.
3. Ouvrir l'icône « Ça Pousse » et accepter la localisation.

## Installer sur Android
1. Ouvrir le lien de l'appli dans **Chrome**.
2. Toucher le bouton **📲 Installer l'appli** en haut de l'accueil (ou menu ⋮ → **Installer l'application** / **Ajouter à l'écran d'accueil**).
3. Ouvrir l'icône « Ça Pousse » et accepter la localisation.

Le rappel du jeudi s'ajoute dans **Google Agenda** sur Android, et dans **Calendrier** sur iPhone.

La publication est automatique (GitHub Pages) à chaque modification de la branche `main`.

## Aucun secret
Aucune clé n'est nécessaire (Open-Meteo et IGN sont sans clé). Si une clé devient nécessaire, elle ira dans un fichier `.env` jamais commité.

## Sources et licences
Voir `docs/DATA_SOURCES.md`. Attributions affichées dans l'appli : Open-Meteo.com (CC BY 4.0), © IGN.
