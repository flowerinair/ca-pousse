# Ça Pousse !

Appli web installable (iPhone et Android) qui estime où et quand les champignons ont des chances de pousser, espèce par espèce, à partir de la météo de la zone (30 jours passés + 7 jours à venir), de l'habitat (forêts, sol, relief) et des observations.

> ⚠️ L'appli ne dit jamais qu'un champignon est comestible et ne fait pas d'identification. Le score est une estimation, pas une garantie.

## État : phase 0 (fondations)
- ✅ Moteur de score en TypeScript (Habitat × Saison × Météo) avec raisons lisibles et niveau de confiance — `app/src/engine/`
- ✅ Fiches et paramètres des 12 espèces dans un JSON modifiable — `app/src/data/species.json` (**brouillon, à faire relire par un mycologue**)
- ✅ Météo réelle de la zone choisie via Open-Meteo (30 jours passés + 8 jours de prévision, cache 3 h) — `app/src/services/openMeteo.ts`
- ✅ Écran « Ça pousse ? » : choix de l'espèce, score du jour, barres J → J+7, « Pourquoi ce score ? », carte IGN où l'on touche pour choisir une zone
- ✅ Pipeline Python (début) : essences BD Forêt → codes d'arbres, pente/exposition, calcaire/siliceux, vérification des sources — `pipeline/`
- ⏳ Carte d'habitat (forêts, sol, altitude) : phase 1. En attendant, l'habitat est « inconnu » et le score plafonne à 50.

## Structure
```
app/        appli Expo (React Native Web) + TypeScript
  App.tsx               écran principal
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

La publication est automatique (GitHub Pages) à chaque modification de la branche `main`.

## Aucun secret
Aucune clé n'est nécessaire (Open-Meteo et IGN sont sans clé). Si une clé devient nécessaire, elle ira dans un fichier `.env` jamais commité.

## Sources et licences
Voir `docs/DATA_SOURCES.md`. Attributions affichées dans l'appli : Open-Meteo.com (CC BY 4.0), © IGN.
