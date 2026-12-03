# Ça Pousse !

Appli web installable (iPhone et Android) qui estime où et quand les champignons ont des chances de pousser, espèce par espèce, à partir de la météo de la zone (30 jours passés + 7 jours à venir), de l'habitat (forêts, sol, relief) et des observations.

> ⚠️ L'appli ne dit jamais qu'un champignon est comestible et ne fait pas d'identification. Le score est une estimation, pas une garantie.

## Fonctions — https://flowerinair.github.io/ca-pousse/
- **Accueil « Ça pousse ? »** : pour chaque espèce favorite, indice 0–100 des forêts à moins de 5 km, aujourd'hui → J+7, phrase simple, raisons, confiance. **Bandeau « Ça pousse autour de vous ! »** quand une espèce passe en bonnes conditions dans la semaine, et **rappel calendrier chaque jeudi à 19 h** (Calendrier sur iPhone, Google Agenda sur Android).
- **Carte** par espèce, curseur de date, zones de 100 m en 5 classes, fond IGN ; toucher une zone → « Pourquoi ce score ? » et **règles d'accès** (forêts publiques ONF en bleu, parcs/réserves en rouge, sinon terrain probablement privé).
- **Pour la forêt sans réseau** : « Télécharger cette zone » (carte IGN zoom 12–15 sur 3, 5 ou 10 km, forêts, météo).
- **Meilleurs coins** à moins de 2 à 40 km, boutons Google Maps / Plans / Waze.
- **Carnet** privé et chiffré, enregistrement en 2 touches même sans réseau, météo des 30 jours d'avant rattachée au retour du réseau.
- **Mes coins qui apprennent** : les trouvailles proches sont regroupées en coins ; l'accueil prévient quand la météo ressemble à celle d'une belle sortie passée.
- **Statistiques** : trouvailles par mois, meilleure période par espèce, saisons, météo habituelle avant mes trouvailles.
- **Sauvegarde chiffrée** (fichier .cpsave + mot de passe) et **partage chiffré d'un coin** (lien + mot de passe donné à part ; la partie secrète du lien n'est jamais envoyée à un serveur).
- **Fiches espèces** avec confusions dangereuses et message de sécurité (**brouillon à faire relire par un mycologue**).
- **Sécurité** : position de la voiture, boussole « retour à la voiture », trace GPS (écran allumé), coordonnées, appel 112, rappel chasse.
- **Données d'habitat** : grille 100 m par département pour toute la France (BD Forêt V2, Masque Forêt 2021-2023, RGE ALTI, BRGM), calculée par GitHub Actions (`Calculer l'habitat`).
- **Calibration** : le score est évalué contre les observations GBIF (workflow `Calibrer le score`, rapport `docs/MODEL_REPORT.md`).
- Limites connues : trace GPS limitée à l'écran allumé (appli web) ; pas de vraies notifications appli fermée (choix : rien n'est envoyé à un serveur) ; pH du sol non utilisé ; règles d'accès indicatives.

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

## Installer sur l'iPhone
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
