# PLAN.md — Plan du projet

*Version 1 — 3 décembre 2026 — en attente de ta validation (aucun code écrit).*

## 0. Tes réponses (3/12/2026) et ce qu'elles changent
- **Zone : la France entière.** Le pipeline traite la France **département par département** (même code partout). L'appli télécharge le département où tu te trouves (et ceux que tu choisis). Fichiers hébergés gratuitement (GitHub Releases). On démarre par un département pilote pour valider, puis on lance toute la France.
- **iPhone, toi et tes proches, budget 0 €.** Sans le compte Apple payant (99 $/an), Apple ne permet pas d'installer une appli « maison » sur l'iPhone d'un proche. Vérifié chez Expo : un build gratuit demande un **Mac + Xcode**, **expire au bout de 7 jours**, 3 appareils max et **ne peut pas être envoyé à quelqu'un d'autre** ; depuis mai 2026, Expo Go n'ouvre que les projets dont on est membre du compte.
- **Ma recommandation : une appli web installable (« PWA »).** On l'ouvre une fois dans Safari, « Ajouter à l'écran d'accueil », et elle se comporte comme une appli : icône, plein écran, hors-ligne, GPS, boussole, appareil photo, notifications (iOS 16.4+). Gratuit, partage par simple lien.
  - On garde **Expo + TypeScript** : la carte devient un « composant DOM » Expo basé sur **MapLibre GL JS** (qui lit les PMTiles nativement). Le même code pourra devenir une vraie appli iPhone plus tard si un jour tu prends le compte Apple.
  - Limite à connaître : sur iPhone, une appli web **ne peut pas enregistrer la trace GPS écran verrouillé**. La position de la voiture, la boussole retour, les coordonnées et le 112 marchent ; la trace n'enregistre que écran allumé (mode « économie » qui réveille l'écran à intervalle).
- **GitHub privé + compte Expo : d'accord.**
- **Alertes (phase 2) à 0 €** : tâche planifiée GitHub Actions gratuite + notifications web.

## 1. L'idée en une phrase
Pour chaque espèce, l'appli colore la forêt autour de toi selon trois questions : **le terrain convient-il ?** (habitat), **est-ce la saison ?** (saison), **la météo des dernières semaines et des prochains jours est-elle bonne ?** (météo). Chaque couleur s'explique en quelques raisons simples.

## 2. Comment l'appli est construite (architecture)

```
  ┌───────────────── SUR TON ORDINATEUR (une fois par zone) ─────────────────┐
  │  Pipeline Python /pipeline                                               │
  │  IGN forêts + relief, BRGM, SoilGrids, OSM  ──►  tuiles « habitat »      │
  │  GBIF + ERA5                               ──►  calibration du modèle    │
  │  Sorties : habitat_<zone>.pmtiles, species.json, MODEL_REPORT.md         │
  └──────────────────────────────────────────────────────────────────────────┘
                                   │ (fichiers inclus dans l'appli / téléchargés)
                                   ▼
  ┌──────────────────────────── SUR TON TÉLÉPHONE ───────────────────────────┐
  │  Appli Expo (React Native + TypeScript)                                  │
  │  • Carte MapLibre : fond topo + tuiles habitat + couleur du score        │
  │  • Moteur de score en TypeScript pur (testé) : Habitat × Saison × Météo  │
  │  • Météo Open-Meteo : 30 jours passés + 8 jours à venir, en cache        │
  │  • Carnet + coins + trace GPS : SQLite chiffré, rien ne sort du téléphone│
  └──────────────────────────────────────────────────────────────────────────┘
```

**Pas de serveur pour le MVP.** Tout tourne sur le téléphone ; le seul appel réseau est la météo (Open-Meteo, sans clé, donc aucun secret à cacher).

### Comment on calcule la météo de la zone (ta précision)
- La zone choisie (autour de toi, ou la zone affichée sur la carte) est découpée en **mailles météo d'environ 3 km** (la finesse réelle des modèles météo : inutile d'aller plus fin).
- Pour chaque maille, **un seul appel groupé** récupère les **30 jours passés + 8 jours de prévision** (Open-Meteo accepte plusieurs points par appel). Résultat gardé en cache 3 h.
- Le moteur calcule pour chaque jour J (aujourd'hui → J+7) les indicateurs **à partir des jours d'avant J** : pluie cumulée sur 7, 15 et 30 jours, jours depuis la dernière bonne pluie, température et humidité du sol, gel, vent, évapotranspiration. Pour J+5, par exemple, les « 7 derniers jours » mélangent pluie observée et pluie prévue, et la **confiance baisse** d'autant.
- La note finale d'une zone = habitat de la maille fine (50–100 m) × saison × météo de sa maille de 3 km.

## 3. Mes remarques sur les choix techniques proposés

| Proposition | Mon avis | Pourquoi |
|---|---|---|
| React Native + Expo + TypeScript | ✅ **Garder** | Un seul code pour iPhone et Android, outils de build en ligne (EAS) qui évitent d'avoir un Mac pour Android. |
| Carte MapLibre | ✅ Garder, **mais ⚠️ pas compatible Expo Go** | La doc officielle le dit : il faut un **development build** (ta propre version de l'appli de test). Je t'expliquerai pas à pas comment l'installer. C'est un passage obligé dès qu'on veut une vraie carte hors-ligne, donc autant le faire dès le début. |
| SQLite chiffré | ✅ Garder (expo-sqlite avec SQLCipher) | Demande aussi le development build — pas de surcoût puisqu'on l'a déjà. Clé de chiffrement rangée dans le coffre-fort du téléphone (Keychain / Keystore). |
| Moteur de score en TypeScript pur | ✅ **Garder, c'est le meilleur choix** | Testable sans téléphone, réutilisable plus tard sur un serveur pour les alertes. |
| Pipeline Python → PMTiles | ✅ Garder, avec une nuance | La lecture directe de PMTiles par MapLibre sur téléphone n'est pas confirmée dans la doc lue 🔎. Je le teste en tout premier ; plan B : format MBTiles, aussi bien géré. |
| Mailles de 50 à 100 m | ⚠️ **Commencer à 100 m, sur ta zone seulement** | La France entière à 50 m = ~220 millions de cases par espèce : trop lourd pour un téléphone. Une zone de 30 km de rayon à 100 m tient en quelques Mo. On élargira par « paquets » de zones téléchargeables (phase 2). |
| Historique Open-Meteo pour la calibration | ⚠️ **Remplacer par ERA5-Land** dans le pipeline | Il faut la météo de milliers d'observations ; ERA5 est gratuit même en commercial et pensé pour ça. Open-Meteo reste parfait côté appli. |
| Pas de serveur au MVP | ✅ D'accord | Pour les **alertes (phase 2)**, les tâches de fond des téléphones (surtout iPhone) ne sont pas fiables. Je proposerai alors une tâche planifiée gratuite (GitHub Actions) qui calcule les scores de tes coins suivis et envoie la notification, **sans connaître tes coins exacts** (seulement des mailles de 3 km choisies par toi). Décision à prendre en phase 2. |
| MaxEnt / régression logistique | ✅ Les deux, comparés | Régression logistique « présence / fond » avec les autres champignons comme fond (corrige le biais routes/villes), validation croisée par blocs spatiaux de 10 km. Résultats dans MODEL_REPORT.md. |

## 4. Le modèle de score

**Score (0–100) = 100 × Habitat × Saison × Météo**, chaque facteur entre 0 et 1, puis ajusté par les observations.

- **Habitat** (fixe, pré-calculé) : arbres hôtes (BD Forêt + Masque Forêt), calcaire/siliceux (BRGM), pH (SoilGrids, poids faible), altitude, pente, exposition, distance à la lisière.
- **Saison** : fenêtre propre à chaque espèce, décalée d'environ +1 semaine par 200 m d'altitude (paramètre modifiable).
- **Météo** : voir §2. Chaque espèce a son délai de pousse après la pluie (ex. cèpes ~10–15 jours, paramètre modifiable).
- **Toutes les valeurs par espèce dans `species.json`**, jamais dans le code.
- **Raisons lisibles** : chaque facteur renvoie aussi ses raisons (« ✓ châtaigniers », « ✓ 32 mm de pluie il y a 11 jours », « ✗ vent desséchant »). L'écran « Pourquoi ce score ? » affiche les 3 à 5 plus importantes.
- **Confiance** (faible / moyenne / bonne) : baisse avec l'horizon de prévision, l'âge de la donnée forêt, le peu d'observations de l'espèce dans la région.
- **Affichage en zones** (5 classes de couleur), jamais de point exact.

Étapes : V1 = règles des cueilleurs (paramètres modifiables) → V2 = calibration statistique sur ta région → on garde la V2 seulement si elle bat la V1 en validation croisée.

## 5. Phases

### Phase 0 — Fondations (≈ 1 semaine)
Dépôt GitHub, squelette Expo + development build installé sur ton téléphone, script de vérification réelle des API, `species.json` avec les 10 espèces (à faire relire par un mycologue avant toute publication).
**Tu pourras** : ouvrir une appli vide sur ton téléphone avec la carte topo de ta zone.

### Phase 1 — MVP (≈ 4 à 6 semaines, livré en 3 sous-étapes testables)
- **1a** Pipeline habitat pour ta zone + moteur de score + carte colorée par espèce avec curseur J → J+7 + « Pourquoi ce score ? ».
- **1b** Accueil « Ça pousse ? », liste « Meilleurs coins à moins de X km » + bouton itinéraire (Google Maps / Plans / Waze), fiches espèces avec confusions dangereuses et message de sécurité.
- **1c** Carnet hors-ligne en 2 touches (météo des 30 jours rattachée au retour du réseau), sécurité en forêt (voiture, trace, boussole retour, coordonnées en grand, bouton 112, rappel chasse), prise en main en 3 écrans.
À chaque sous-étape : tests verts + résumé « comment l'essayer sur mon téléphone ».

### Phase 2 — Hors-ligne, alertes, coins qui apprennent, statistiques
Téléchargement d'une zone, alertes et bulletin du jeudi, comparaison avec tes meilleures sorties, graphiques. Calibration statistique + MODEL_REPORT.md. Test « forêts anciennes ».

### Phase 3 — optionnelle
Couche réglementation (ONF, INPN), partage chiffré d'un coin, sauvegarde chiffrée.

## 6. Risques et parades

| Risque | Gravité | Parade |
|---|---|---|
| Le score se trompe (modèle encore jamais validé) | Haute | Message clair « estimation, pas une garantie », niveau de confiance, calibration + validation croisée, ton carnet sert de vérité terrain. |
| Sécurité alimentaire | Très haute | Jamais « comestible », pas d'identification photo, confusions dangereuses + message sur chaque fiche, relecture par un mycologue avant publication. |
| Licences si publication commerciale | Moyenne | Open-Meteo payant, observations CC BY-NC exclues, BRGM à clarifier. Sans souci en usage perso. |
| Données forêt anciennes (2007–2018) | Moyenne | Croisement avec Masque Forêt 2021–2023 ; passage à BD Forêt V3 quand elle sort. |
| Peu d'observations pour certaines espèces (ex. lactaire sanguin) | Moyenne | Rester sur les règles expertes, confiance « faible » affichée. |
| Biais d'observation (près des routes) | Moyenne | Fond « autres champignons », validation par blocs spatiaux. |
| Installation sur iPhone plus compliquée | Moyenne | Development build : compte développeur Apple (99 $/an) ou Mac + Xcode. Android : simple fichier à installer. |
| PMTiles non lu nativement | Faible | Plan B MBTiles. |
| Batterie (GPS, carte) | Moyenne | Trace GPS seulement quand tu l'actives, précision réduite hors navigation, mode sombre/contraste fort. |
| Sites MNHN/INPN perturbés | Faible | GBIF suffit pour le MVP. |

## 7. Ce qui ne change pas (règles non négociables)
Sécurité (jamais « comestible »), vie privée (tout reste sur le téléphone, export possible), légalité (propriétaire du terrain, règles locales, risque incendie), honnêteté (le score est une estimation). Elles seront couvertes par des tests automatiques (ex. un test qui échoue si le mot « comestible » apparaît dans une fiche).

## 8. Noms possibles
1. **Ça Pousse !** — reprend l'écran d'accueil, simple et parlant.
2. **Coin Secret** — l'esprit cueilleur : tes coins restent à toi.
3. **Sous-Bois** — doux, français, facile à retenir.
4. **Champi'Météo** — dit exactement ce que fait l'appli.
5. **Le Flair** — le flair du cueilleur, aidé par les données.

Ma préférence : **Ça Pousse !**
