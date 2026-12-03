/**
 * Fast scoring of a whole habitat grid (≈1 million cells) for one species group and one day.
 * Same formula as scoreSpecies(), but factors are memoised:
 *  - habitat per (forest class, rock, altitude/50 m, steep, lisière)
 *  - season per (altitude/50 m, latitude/0.1°)
 *  - weather per weather cell
 */
import { combine } from './calibration';
import { habitatFactor } from './habitat';
import { seasonFactor } from './season';
import type { DailyWeather, HabitatCell, Species } from './types';
import { computeIndicators, weatherFactor } from './weather';

export const NO_SCORE = 255;

export interface GridLike {
  width: number;
  height: number;
  forest: Uint8Array;
  rock: Uint8Array;
  altitude: Uint16Array;
  slope: Uint8Array;
  flags: Uint8Array;
  classes: { arbres: Record<string, number> }[];
  /** latitude of the centre of a row */
  rowLatitude(row: number): number;
}

const ROCKS = [null, 'calcaire', 'siliceux', 'mixte'] as const;
const FLAG_LISIERE = 1;
const FLAG_IN_DEP = 2;
/** Habitat of a cell outside forests (meadows, hedges, orchards…): scored only for open-land species. */
export const OPEN_LAND = { prairie: 1 };

export interface GridScoreInput {
  grid: GridLike;
  species: Species[];
  date: string;
  /** weather series per weather cell; each must contain `date` */
  weather: DailyWeather[][];
  /** weather cell index (into `weather`) for each grid cell row/col */
  weatherIndex(row: number, col: number): number;
  /** only score this window (inclusive row/col ranges); other cells stay NO_SCORE */
  window?: { r0: number; r1: number; c0: number; c1: number };
}

/** Returns one byte per cell: 0–100 score, or NO_SCORE (255) outside forests (open land is scored for meadow species such as the parasol). */
export function scoreGrid({ grid, species, date, weather, weatherIndex, window }: GridScoreInput): Uint8Array {
  const { width, height } = grid;
  const out = new Uint8Array(width * height).fill(NO_SCORE);

  // Weather factor per (weather cell, species), computed lazily (a window only needs a few cells).
  const wfCache: (number[] | undefined)[] = new Array(weather.length);
  const weatherFactors = (k: number): number[] | undefined => {
    let v = wfCache[k];
    if (!v && weather[k]) {
      const series = weather[k];
      const i = series.findIndex((d) => d.date === date);
      v = species.map((sp) => (i < 0 ? 0 : weatherFactor(sp, computeIndicators(series, i, sp.meteo.pluieDeclencheurMm)).value));
      wfCache[k] = v;
    }
    return v;
  };

  const habitatMemo = new Map<number, number[]>();
  const seasonMemo = new Map<number, number[]>();
  const wIdxRow = new Int32Array(width);

  const openLand = species.some((sp) => (sp.arbres.prairie ?? 0) > 0);
  const r0 = Math.max(0, window?.r0 ?? 0);
  const r1 = Math.min(height - 1, window?.r1 ?? height - 1);
  const c0 = Math.max(0, window?.c0 ?? 0);
  const c1 = Math.min(width - 1, window?.c1 ?? width - 1);
  for (let row = r0; row <= r1; row++) {
    const lat = grid.rowLatitude(row);
    const latKey = Math.round(lat * 10);
    for (let col = c0; col <= c1; col++) wIdxRow[col] = weatherIndex(row, col);
    for (let col = c0; col <= c1; col++) {
      const i = row * width + col;
      const cls = grid.forest[i];
      if (cls === 0 && (!openLand || !(grid.flags[i] & FLAG_IN_DEP))) continue;
      const alt = grid.altitude[i];
      const altBucket = alt === 65535 ? 9999 : Math.round(alt / 50);
      const steep = grid.slope[i] !== 255 && grid.slope[i] > 35 ? 1 : 0;
      const lis = grid.flags[i] & FLAG_LISIERE ? 1 : 0;
      const rock = grid.rock[i];

      const hKey = ((cls * 4 + rock) * 10000 + altBucket) * 4 + steep * 2 + lis;
      let h = habitatMemo.get(hKey);
      if (!h) {
        const cell: HabitatCell = {
          arbres: cls === 0 ? OPEN_LAND : (grid.classes[cls]?.arbres ?? {}),
          roche: ROCKS[rock] ?? null,
          ph: null,
          altitude: altBucket === 9999 ? null : altBucket * 50,
          pente: steep ? 40 : 0,
          exposition: null,
          lisiere: lis === 1,
          latitude: lat,
        };
        h = species.map((sp) => habitatFactor(sp, cell).value);
        habitatMemo.set(hKey, h);
      }

      const sKey = altBucket * 10000 + latKey;
      let s = seasonMemo.get(sKey);
      if (!s) {
        s = species.map((sp) => seasonFactor(sp, date, altBucket === 9999 ? null : altBucket * 50, latKey / 10).value);
        seasonMemo.set(sKey, s);
      }

      const w = weatherFactors(wIdxRow[col]);
      let best = 0;
      for (let k = 0; k < species.length; k++) {
        const v = w ? combine(h[k], s[k], w[k]) : 0;
        if (v > best) best = v;
      }
      out[i] = Math.round(100 * best);
    }
  }
  return out;
}

/** Score class used for colours and legends: 0 défavorable … 4 très favorable. */
export function scoreClass(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score >= 70) return 4;
  if (score >= 50) return 3;
  if (score >= 30) return 2;
  if (score >= 10) return 1;
  return 0;
}

export interface Spot {
  lat: number;
  lon: number;
  score: number;
  distanceKm: number;
  /** cell index of the best cell in the zone */
  cellIndex: number;
}

/**
 * Best zones within `radiusKm` of a point. The grid is cut into blocks of `block`×`block` cells
 * (5×5 cells ≈ 500 m); a block's score is the mean of its best quarter of forest cells,
 * so one isolated cell cannot make a zone look great.
 */
export function bestSpots(
  scores: Uint8Array,
  grid: { width: number; height: number; center(i: number): { lat: number; lon: number } },
  from: { lat: number; lon: number },
  radiusKm: number,
  max = 10,
  block = 5,
): Spot[] {
  const spots: Spot[] = [];
  for (let r0 = 0; r0 < grid.height; r0 += block) {
    for (let c0 = 0; c0 < grid.width; c0 += block) {
      const vals: { v: number; i: number }[] = [];
      for (let r = r0; r < Math.min(r0 + block, grid.height); r++)
        for (let c = c0; c < Math.min(c0 + block, grid.width); c++) {
          const i = r * grid.width + c;
          if (scores[i] !== NO_SCORE) vals.push({ v: scores[i], i });
        }
      if (vals.length < Math.ceil((block * block) / 4)) continue; // too little forest
      vals.sort((a, b) => b.v - a.v);
      const top = vals.slice(0, Math.max(1, Math.ceil(vals.length / 4)));
      const score = Math.round(top.reduce((s, x) => s + x.v, 0) / top.length);
      if (score < 10) continue;
      const centre = grid.center(top[0].i);
      const d = haversineKm(from, centre);
      if (d > radiusKm) continue;
      spots.push({ ...centre, score, distanceKm: Math.round(d * 10) / 10, cellIndex: top[0].i });
    }
  }
  // Sort by score, then distance; keep zones at least 1 km apart.
  spots.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);
  const kept: Spot[] = [];
  for (const s of spots) {
    if (kept.every((k) => haversineKm(k, s) >= 1)) kept.push(s);
    if (kept.length >= max) break;
  }
  return kept;
}

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Compass bearing (0 = north, clockwise) from a to b, in degrees. */
export function bearingDeg(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}
