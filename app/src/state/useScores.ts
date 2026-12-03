/** Scores of the whole habitat grid for one species group and one day, plus the coloured image. */
import { useMemo } from 'react';
import { scoreGrid, NO_SCORE } from '../engine/gridScore';
import { GROUPS, SPECIES } from '../data/species';
import type { HabitatGrid } from '../services/habitat';
import { weatherIndexFn, type AreaWeather } from '../services/weatherGrid';
import type { MapOverlay } from '../components/MapView.types';

const RGBA: [number, number, number, number][] = [
  [189, 189, 189, 110], // défavorable (light grey, translucent)
  [255, 179, 0, 200],
  [192, 202, 51, 215],
  [67, 160, 71, 230],
  [27, 94, 32, 240],
];

export function classOf(score: number): number {
  return score >= 70 ? 4 : score >= 50 ? 3 : score >= 30 ? 2 : score >= 10 ? 1 : 0;
}

export function useGridScores(grid: HabitatGrid | null, aw: AreaWeather | null, groupId: string, date: string) {
  return useMemo(() => {
    if (!grid || !aw) return null;
    const group = GROUPS.find((g) => g.id === groupId);
    if (!group) return null;
    const species = SPECIES.filter((s) => group.especes.includes(s.id));
    const t0 = Date.now();
    const scores = scoreGrid({ grid, species, date, weather: aw.series, weatherIndex: weatherIndexFn(aw) });
    const ms = Date.now() - t0;
    return { scores, ms, overlay: renderOverlay(grid, scores) };
  }, [grid, aw, groupId, date]);
}

export function renderOverlay(grid: HabitatGrid, scores: Uint8Array): MapOverlay | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = grid.width;
  canvas.height = grid.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(grid.width, grid.height);
  const d = img.data;
  for (let i = 0; i < scores.length; i++) {
    const s = scores[i];
    if (s === NO_SCORE) continue;
    const c = RGBA[classOf(s)];
    const o = i * 4;
    d[o] = c[0];
    d[o + 1] = c[1];
    d[o + 2] = c[2];
    d[o + 3] = c[3];
  }
  ctx.putImageData(img, 0, 0);
  return { url: canvas.toDataURL('image/png'), corners: grid.meta.corners };
}
