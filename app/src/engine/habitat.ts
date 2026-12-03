import type { FactorResult, HabitatCell, Reason, Species } from './types';
import { clamp01, trapezoid } from './util';

/** Human-readable French names for tree codes produced by the pipeline. */
export const TREE_LABELS: Record<string, string> = {
  chene: 'chênes',
  chataignier: 'châtaigniers',
  hetre: 'hêtres',
  charme: 'charmes',
  tilleul: 'tilleuls',
  frene: 'frênes',
  orme: 'ormes',
  peuplier: 'peupliers',
  pommier: 'pommiers',
  bouleau: 'bouleaux',
  pin: 'pins',
  epicea: 'épicéas',
  sapin: 'sapins',
  douglas: 'douglas',
  feuillus_mixtes: 'feuillus mélangés',
  coniferes_mixtes: 'résineux mélangés',
  lisiere: 'lisière',
  prairie: 'terrain découvert (prairies, haies)',
};

export function habitatFactor(sp: Species, cell: HabitatCell): FactorResult {
  const reasons: Reason[] = [];

  // Trees: weighted share of host trees.
  const entries = Object.entries(cell.arbres).filter(([, share]) => share > 0);
  let trees: number;
  if (entries.length === 0) {
    trees = 0.5;
    reasons.push({ kind: 'info', text: 'Essences d’arbres inconnues ici', weight: 4 });
  } else {
    const total = entries.reduce((s, [, share]) => s + share, 0);
    trees = entries.reduce((s, [code, share]) => s + share * (sp.arbres[code] ?? 0), 0) / total;
    const ranked = [...entries].sort((a, b) => b[1] * (sp.arbres[b[0]] ?? 0) - a[1] * (sp.arbres[a[0]] ?? 0));
    const best = ranked[0];
    const w = sp.arbres[best[0]] ?? 0;
    const label = TREE_LABELS[best[0]] ?? best[0];
    if (w >= 0.6) reasons.push({ kind: 'plus', text: label, weight: 7 });
    else if (w >= 0.3) reasons.push({ kind: 'info', text: `${label} : arbres moyennement favorables`, weight: 6 });
    else reasons.push({ kind: 'moins', text: 'Pas d’arbres associés à cette espèce', weight: 9 });
  }
  if (cell.lisiere && (sp.arbres.lisiere ?? 0) > 0) {
    trees = Math.max(trees, sp.arbres.lisiere);
    reasons.push({ kind: 'plus', text: 'lisière', weight: 4 });
  } else if (cell.lisiere) {
    trees = clamp01(trees * 1.05);
  }

  // Soil.
  let soil = 0.8;
  if (cell.roche === 'calcaire') soil = sp.sol.calcaire;
  else if (cell.roche === 'siliceux') soil = sp.sol.siliceux;
  else if (cell.roche === 'mixte') soil = (sp.sol.calcaire + sp.sol.siliceux) / 2;
  if (cell.roche && soil >= 0.8) reasons.push({ kind: 'plus', text: `sol ${cell.roche}`, weight: 3 });
  if (cell.roche && soil < 0.5) reasons.push({ kind: 'moins', text: `sol ${cell.roche} peu adapté`, weight: 5 });
  if (cell.ph != null && (cell.ph < sp.sol.phMin || cell.ph > sp.sol.phMax)) {
    soil *= 0.8;
    reasons.push({ kind: 'moins', text: `pH du sol ${cell.ph.toFixed(1)} peu adapté`, weight: 2 });
  }

  // Altitude.
  let alt = 1;
  if (cell.altitude != null) {
    const { min, optMin, optMax, max } = sp.altitude;
    alt = cell.altitude < min || cell.altitude > max ? 0 : Math.max(0.3, trapezoid(cell.altitude, min - 1, optMin, optMax, max + 1));
    if (alt === 0) reasons.push({ kind: 'moins', text: `Altitude ${Math.round(cell.altitude)} m hors de la zone de l'espèce`, weight: 10 });
  }

  // Very steep slopes: harder to find, often thin soils.
  const slope = cell.pente != null && cell.pente > 35 ? 0.6 : 1;
  if (slope < 1) reasons.push({ kind: 'moins', text: 'Pente très forte', weight: 2 });

  return { value: clamp01(trees * soil * alt * slope), reasons };
}
