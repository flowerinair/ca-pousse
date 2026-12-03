"""Calibration, step 3: does the score separate each species' records from other fungi records?

Reads scored.jsonl (app/scripts/calib-score.ts) and writes MODEL_REPORT.md + calibration.json.

Method
- For each species: presences (records of the species) vs target-group background (records of other
  fungi in France, same filters). Both come from people who look for mushrooms, so the comparison
  measures what the score adds beyond "where and when people go out".
- Metric: AUC (0.5 = no better than chance, 1 = perfect ranking).
- Calibration: logistic regression on log(habitat), log(season), log(weather), pooled over species.
  Its coefficients are exponents: score = 100 × habitat^a × season^b × weather^c.
- Validation: spatial block cross-validation (blocks of 0.5° ≈ 50 km, 5 folds), so that a model is
  never tested on places close to where it was fitted.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

import numpy as np

EPS = 0.02  # floor for log() of a zero factor
MIN_PRESENCES = 30


def auc(score: np.ndarray, y: np.ndarray) -> float:
    """Mann-Whitney AUC with ties counted as 1/2."""
    pos, neg = score[y == 1], score[y == 0]
    if len(pos) == 0 or len(neg) == 0:
        return float("nan")
    order = np.argsort(np.concatenate([pos, neg]), kind="mergesort")
    allv = np.concatenate([pos, neg])[order]
    ranks = np.empty(len(allv))
    i = 0
    while i < len(allv):
        j = i
        while j + 1 < len(allv) and allv[j + 1] == allv[i]:
            j += 1
        ranks[i : j + 1] = (i + j) / 2 + 1
        i = j + 1
    r = np.empty(len(allv))
    r[order] = ranks
    rpos = r[: len(pos)].sum()
    return float((rpos - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


def logistic(X: np.ndarray, y: np.ndarray, w: np.ndarray | None = None, l2: float = 1e-3, iters: int = 50) -> np.ndarray:
    """IRLS logistic regression with an intercept (first coefficient) and a light ridge penalty."""
    Xb = np.column_stack([np.ones(len(X)), X])
    w = np.ones(len(y)) if w is None else w
    beta = np.zeros(Xb.shape[1])
    for _ in range(iters):
        p = 1 / (1 + np.exp(-np.clip(Xb @ beta, -30, 30)))
        W = w * p * (1 - p) + 1e-9
        H = Xb.T @ (Xb * W[:, None]) + l2 * np.eye(len(beta))
        g = Xb.T @ (w * (y - p)) - l2 * beta
        step = np.linalg.solve(H, g)
        beta += step
        if np.max(np.abs(step)) < 1e-8:
            break
    return beta


def block_folds(lat: np.ndarray, lon: np.ndarray, k: int = 5, size: float = 0.5, seed: int = 7) -> np.ndarray:
    blocks = [f"{int(np.floor(a / size))}:{int(np.floor(b / size))}" for a, b in zip(lat, lon)]
    uniq = sorted(set(blocks))
    rng = np.random.default_rng(seed)
    fold_of = dict(zip(uniq, rng.integers(0, k, len(uniq))))
    return np.array([fold_of[b] for b in blocks])


def load(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def design(rows: list[dict], species_ids: list[str]):
    """Stacked dataset: for each species, its presences (y=1) and all background rows (y=0)."""
    bg = [r for r in rows if r["kind"] == "background"]
    X, y, sp, lat, lon, wts = [], [], [], [], [], []
    for sid in species_ids:
        pres = [r for r in rows if r["kind"] == "presence" and r["species"] == sid]
        if len(pres) < MIN_PRESENCES:
            continue
        for r, lab in [(r, 1) for r in pres] + [(r, 0) for r in bg]:
            X.append(r["factors"][sid])
            y.append(lab)
            sp.append(sid)
            lat.append(r["lat"])
            lon.append(r["lon"])
            # each species weighs the same; presences and background balanced inside a species
            wts.append(0.5 / len(pres) if lab else 0.5 / len(bg))
    X = np.array(X, dtype=float)
    return X, np.array(y), np.array(sp), np.array(lat), np.array(lon), np.array(wts) * len(y) / max(1, len(set(sp)))


def fmt(x: float) -> str:
    return "—" if x != x else f"{x:.2f}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("scored")
    ap.add_argument("--stats", default=None)
    ap.add_argument("--report", default="MODEL_REPORT.md")
    ap.add_argument("--calibration", default="calibration.json")
    a = ap.parse_args()
    rows = load(Path(a.scored))
    stats = json.loads(Path(a.stats).read_text()) if a.stats else {}
    species_ids = sorted({r["species"] for r in rows if r["kind"] == "presence"})
    n_bg = sum(r["kind"] == "background" for r in rows)

    # --- per species: AUC of each factor and of the rule score, all records and with habitat known
    table = []
    for sid in species_ids:
        pres = [r for r in rows if r["kind"] == "presence" and r["species"] == sid]
        if len(pres) < MIN_PRESENCES:
            table.append((sid, len(pres), None))
            continue
        sub = pres + [r for r in rows if r["kind"] == "background"]
        y = np.array([1 if r["kind"] == "presence" else 0 for r in sub])
        F = np.array([r["factors"][sid] for r in sub])
        known = np.array([r["habitatKnown"] for r in sub])
        res = {
            "habitat": auc(F[known, 0], y[known]),
            "saison": auc(F[:, 1], y),
            "meteo": auc(F[:, 2], y),
            "saison_meteo": auc(F[:, 1] * F[:, 2], y),
            "score": auc(F[known].prod(axis=1), y[known]),
            "known_share": float(known[y == 1].mean()),
            "forest_share_pres": float(np.mean([r["forest"] for r in pres if r["habitatKnown"]] or [np.nan])),
        }
        table.append((sid, len(pres), res))

    # --- pooled calibration with spatial block CV (habitat known only)
    known_rows = [r for r in rows if r["habitatKnown"]]
    X, y, sp, lat, lon, w = design(known_rows, species_ids)
    cv = {"rule": [], "calibrated": []}
    exps = np.array([1.0, 1.0, 1.0])
    if len(y) > 0 and y.sum() > 0:
        L = np.log(np.maximum(X, EPS))
        folds = block_folds(lat, lon)
        pred_rule = L.sum(axis=1)
        pred_cal = np.zeros(len(y))
        for k in range(5):
            tr, te = folds != k, folds == k
            if te.sum() == 0 or y[tr].sum() == 0:
                continue
            beta = logistic(L[tr], y[tr], w[tr])
            pred_cal[te] = L[te] @ beta[1:]
        # AUC within each species (scores are only compared inside a species in the app), then mean
        for sid in sorted(set(sp)):
            m = sp == sid
            cv["rule"].append(auc(pred_rule[m], y[m]))
            cv["calibrated"].append(auc(pred_cal[m], y[m]))
        beta = logistic(L, y, w)
        exps = beta[1:]
    rule_cv = float(np.nanmean(cv["rule"])) if cv["rule"] else float("nan")
    cal_cv = float(np.nanmean(cv["calibrated"])) if cv["calibrated"] else float("nan")
    # Exponents must stay positive and moderate to keep the score readable.
    exps_clipped = np.clip(exps, 0.25, 2.0)
    adopt = bool(cal_cv == cal_cv and rule_cv == rule_cv and cal_cv - rule_cv >= 0.01 and np.all(exps > 0))
    calibration = {
        "version": 1,
        "date": date.today().isoformat(),
        "adopted": adopt,
        "exponents": {
            "habitat": round(float(exps_clipped[0]), 2) if adopt else 1,
            "saison": round(float(exps_clipped[1]), 2) if adopt else 1,
            "meteo": round(float(exps_clipped[2]), 2) if adopt else 1,
        },
        "fitted": {"habitat": round(float(exps[0]), 3), "saison": round(float(exps[1]), 3), "meteo": round(float(exps[2]), 3)},
        "cvAuc": {"rule": round(rule_cv, 3), "calibrated": round(cal_cv, 3)},
        "note": "Généré par pipeline/champi_pipeline/calibrate_fit.py — voir MODEL_REPORT.md",
    }
    Path(a.calibration).write_text(json.dumps(calibration, indent=1, ensure_ascii=False) + "\n")

    # --- descriptive: weather before presences vs background
    def med(vals):
        v = [x for x in vals if x is not None]
        return float(np.median(v)) if v else float("nan")

    bg = [r for r in rows if r["kind"] == "background"]
    licences = Counter(r.get("licence", "?") for r in rows)
    months_bg = Counter(int(r["date"][5:7]) for r in bg)

    lines = [
        "# MODEL_REPORT — calibration du score « Ça pousse »",
        "",
        f"Généré automatiquement le {date.today().isoformat()} par `pipeline/champi_pipeline/calibrate_fit.py` (workflow GitHub « Calibrer le score »).",
        "",
        "## En bref",
        "",
        f"- **{sum(1 for r in rows if r['kind']=='presence')} observations** des espèces suivies et **{n_bg} observations d'autres champignons** (France, 2012–2025, position à 1 km près, datées au jour), source GBIF.",
        "- Pour chacune : la météo des 30 jours d'avant (Open-Meteo, archives ERA5) et l'habitat de notre carte 100 m.",
        "- Question posée : le score classe-t-il mieux les observations **de l'espèce** que celles des **autres champignons** ? "
        "Les deux sont faites par des gens qui cherchent des champignons, donc on mesure ce que le score ajoute au simple « on sort quand c'est la saison ».",
        f"- Résultat global (validation croisée par blocs de 50 km) : AUC du score actuel **{fmt(rule_cv)}**, du score recalibré **{fmt(cal_cv)}** "
        "(0,5 = hasard, 1 = parfait).",
        f"- Décision : **{'recalibration adoptée' if adopt else 'score actuel conservé'}** "
        + (
            f"(exposants habitat {calibration['exponents']['habitat']}, saison {calibration['exponents']['saison']}, météo {calibration['exponents']['meteo']})."
            if adopt
            else "(le gain de la recalibration est inférieur à 0,01 d'AUC ou incohérent)."
        ),
        "",
        "## Résultats par espèce (AUC)",
        "",
        "| Espèce | Obs. | Habitat | Saison | Météo | Saison × météo | Score complet | Obs. avec habitat | Obs. en forêt |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for sid, n, res in table:
        if res is None:
            lines.append(f"| {sid} | {n} | trop peu d'observations | | | | | | |")
        else:
            lines.append(
                f"| {sid} | {n} | {fmt(res['habitat'])} | {fmt(res['saison'])} | {fmt(res['meteo'])} | {fmt(res['saison_meteo'])} | **{fmt(res['score'])}** | {res['known_share']:.0%} | {fmt(res['forest_share_pres'])} |"
            )
    lines += [
        "",
        "Lecture : au-dessus de 0,7 le facteur sépare bien l'espèce des autres champignons ; vers 0,5 il n'apporte rien **dans cette comparaison**. "
        "La météo est attendue proche de 0,5 : les autres champignons poussent aussi après la pluie. Elle est utile pour dire *quand* sortir, pas *quelle* espèce.",
        "",
        "## Météo médiane avant les observations",
        "",
        "| Groupe | Pluie 15 j (mm) | Pluie 30 j (mm) | Jours depuis la dernière bonne pluie | Température du sol (°C) |",
        "|---|---|---|---|---|",
    ]
    for sid in species_ids:
        p = [r for r in rows if r["kind"] == "presence" and r["species"] == sid]
        lines.append(
            f"| {sid} | {fmt(med([r['ind']['rain15'] for r in p]))} | {fmt(med([r['ind']['rain30'] for r in p]))} | {fmt(med([r['ind']['daysSinceGoodRain'] for r in p]))} | {fmt(med([r['ind']['soilTemp'] for r in p]))} |"
        )
    lines.append(
        f"| autres champignons | {fmt(med([r['ind']['rain15'] for r in bg]))} | {fmt(med([r['ind']['rain30'] for r in bg]))} | {fmt(med([r['ind']['daysSinceGoodRain'] for r in bg]))} | {fmt(med([r['ind']['soilTemp'] for r in bg]))} |"
    )
    lines += [
        "",
        "## Méthode",
        "",
        "1. **Observations** (`calibrate_fetch.py`) : API GBIF `occurrence/search`, pays FR, coordonnées sans problème signalé, incertitude ≤ 1 000 m, "
        "date au jour, 2012–2025, tirage aléatoire de pages réparti par année. Fond : règne Fungi, mêmes filtres, sans les espèces suivies.",
        "2. **Météo** : API Open-Meteo *archive* (ERA5), point arrondi à 0,1° comme dans l'appli, 30 jours avant l'observation.",
        "3. **Score** (`app/scripts/calib-score.ts`) : le moteur de l'appli lui-même (mêmes fichiers TypeScript), avec la grille d'habitat 100 m du département.",
        "4. **Évaluation et calibration** (`calibrate_fit.py`) : AUC par facteur et pour le score ; régression logistique sur log(habitat), log(saison), log(météo), "
        "toutes espèces ensemble, poids égaux par espèce ; validation croisée spatiale (blocs de 0,5°, 5 groupes).",
        "",
        "## Limites (à lire)",
        "",
        "- Les observations GBIF ne sont pas un inventaire : elles suivent les promeneurs (routes, week-ends, régions actives). Le fond « autres champignons » corrige une partie de ce biais, pas tout.",
        "- Position à 1 km près contre des cases de 100 m : l'habitat d'une observation peut être celui d'une case voisine (bord de forêt, prairie).",
        "- Météo à 10 km et réanalyse ERA5 : les orages locaux sont mal vus.",
        "- Aucune donnée d'absence : on ne peut pas dire « 30 % de chances d'en trouver ». Le score reste un classement relatif, pas une probabilité.",
        "- Forêts anciennes (IGN) : pas encore testées (pas de service de requête par point gratuit et simple) ; pH du sol non utilisé.",
        "",
        "## Données et licences",
        "",
        f"- Licences des observations utilisées : {', '.join(f'{k} ({v})' for k, v in licences.most_common())}. Usage d'évaluation non commercial ; aucune observation n'est publiée dans l'appli.",
        f"- {stats.get('datasets', '?')} jeux de données GBIF. Clés taxonomiques : {stats.get('taxonKeys', {})}.",
        "- Météo : Open-Meteo.com (CC BY 4.0), réanalyse ERA5 (Copernicus).",
        f"- Mois des observations du fond (contrôle) : {dict(sorted(months_bg.items()))}.",
        "",
    ]
    Path(a.report).write_text("\n".join(lines))
    print(json.dumps(calibration, ensure_ascii=False))


if __name__ == "__main__":
    main()
