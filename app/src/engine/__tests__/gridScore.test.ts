import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../data/species';
import { NO_SCORE, bearingDeg, bestSpots, haversineKm, scoreClass, scoreGrid, type GridLike } from '../gridScore';
import { scoreSpecies } from '../score';
import type { DailyWeather } from '../types';
import { addDays } from '../util';

const TODAY = '2026-10-01';
const edulis = SPECIES.find((s) => s.id === 'boletus_edulis')!;

function weatherSeries(rainDaysAgo: number | null): DailyWeather[] {
  const out: DailyWeather[] = [];
  for (let k = -30; k <= 7; k++)
    out.push({
      date: addDays(TODAY, k),
      precipMm: rainDaysAgo != null && k === -rainDaysAgo ? 30 : 1.5,
      tMeanC: 15,
      tMinC: 7,
      soilTempC: 14,
      soilMoisture: 0.3,
      et0Mm: 1,
      windMaxKmh: 15,
      forecast: k > 0,
    });
  return out;
}

/** 4×4 grid: left half chestnut forest, right half not forest; row 3 = beech at 1900 m. */
function makeGrid(): GridLike & { center(i: number): { lat: number; lon: number } } {
  const w = 4;
  const h = 4;
  const forest = new Uint8Array(w * h);
  const altitude = new Uint16Array(w * h).fill(400);
  for (let r = 0; r < h; r++) for (let c = 0; c < 2; c++) forest[r * w + c] = r === 3 ? 2 : 1;
  for (let c = 0; c < w; c++) altitude[3 * w + c] = 2500;
  return {
    width: w,
    height: h,
    forest,
    rock: new Uint8Array(w * h).fill(2),
    altitude,
    slope: new Uint8Array(w * h).fill(5),
    flags: new Uint8Array(w * h),
    classes: [{ arbres: {} }, { arbres: { chataignier: 1 } }, { arbres: { hetre: 1 } }],
    rowLatitude: () => 45.5,
    center: (i: number) => ({ lat: 45.5 - Math.floor(i / w) * 0.01, lon: 1.5 + (i % w) * 0.01 }),
  };
}

describe('scoreGrid', () => {
  it('scores forest cells only and matches scoreSpecies for one cell', () => {
    const grid = makeGrid();
    const series = weatherSeries(11);
    const scores = scoreGrid({ grid, species: [edulis], date: TODAY, weather: [series], weatherIndex: () => 0 });
    expect(scores[2]).toBe(NO_SCORE);
    const ref = scoreSpecies({
      species: edulis,
      habitat: { arbres: { chataignier: 1 }, roche: 'siliceux', ph: null, altitude: 400, pente: 0, exposition: null, lisiere: false, latitude: 45.5 },
      weather: series,
      date: TODAY,
      today: TODAY,
    });
    expect(scores[0]).toBe(ref.score);
    expect(scores[0]).toBeGreaterThan(50);
    // Above the species' maximum altitude → 0.
    expect(scores[12]).toBe(0);
  });

  it('uses the weather of each cell', () => {
    const grid = makeGrid();
    const scores = scoreGrid({ grid, species: [edulis], date: TODAY, weather: [weatherSeries(11), weatherSeries(null)], weatherIndex: (r) => (r < 2 ? 0 : 1) });
    expect(scores[0]).toBeGreaterThan(scores[2 * 4]);
  });
});

describe('bestSpots', () => {
  it('ranks zones by score and filters by distance', () => {
    const grid = { width: 10, height: 10, center: (i: number) => ({ lat: 45 + Math.floor(i / 10) * 0.009, lon: 2 + (i % 10) * 0.0127 }) };
    const scores = new Uint8Array(100).fill(NO_SCORE);
    for (let i = 0; i < 25; i++) scores[Math.floor(i / 5) * 10 + (i % 5)] = 40; // block (0,0)
    for (let i = 0; i < 25; i++) scores[(5 + Math.floor(i / 5)) * 10 + 5 + (i % 5)] = 80; // block (5,5)
    const spots = bestSpots(scores, grid, { lat: 45, lon: 2 }, 50);
    expect(spots.map((s) => s.score)).toEqual([80, 40]);
    expect(bestSpots(scores, grid, { lat: 45, lon: 2 }, 0.3).map((s) => s.score)).toEqual([40]);
  });
});

describe('geo helpers', () => {
  it('distance and bearing', () => {
    expect(haversineKm({ lat: 45, lon: 2 }, { lat: 46, lon: 2 })).toBeCloseTo(111.2, 0);
    expect(bearingDeg({ lat: 45, lon: 2 }, { lat: 46, lon: 2 })).toBeCloseTo(0, 1);
    expect(bearingDeg({ lat: 45, lon: 2 }, { lat: 45, lon: 3 })).toBeCloseTo(90, 0);
  });
  it('score classes', () => {
    expect([0, 15, 35, 55, 90].map(scoreClass)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('open land (meadow species)', () => {
  it('scores meadows for the parasol but never for ceps', () => {
    const g = makeGrid();
    g.flags.fill(2); // all cells inside the département
    const weather = [weatherSeries(10)];
    const parasol = SPECIES.filter((s) => s.id === 'macrolepiota_procera');
    const meadow = 1 * 4 + 3;
    const ceps = scoreGrid({ grid: g, species: [edulis], date: TODAY, weather, weatherIndex: () => 0 });
    const para = scoreGrid({ grid: g, species: parasol, date: TODAY, weather, weatherIndex: () => 0 });
    expect(ceps[meadow]).toBe(NO_SCORE);
    expect(para[meadow]).not.toBe(NO_SCORE);
    expect(para[meadow]).toBeGreaterThan(0);
  });
});
