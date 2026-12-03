import { describe, expect, it } from 'vitest';
import { GROUPS, SPECIES, groupById } from '../../data/species';
import { habitatFactor } from '../habitat';
import { scoreGroup, scoreSpecies, scoreWeek, summarySentence, topReasons } from '../score';
import { seasonFactor } from '../season';
import type { DailyWeather, HabitatCell } from '../types';
import { addDays, dayOfYear, trapezoid } from '../util';
import { computeIndicators, weatherFactor } from '../weather';

const edulis = SPECIES.find((s) => s.id === 'boletus_edulis')!;
const morel = SPECIES.find((s) => s.id === 'morchella_spp')!;
const tube = SPECIES.find((s) => s.id === 'craterellus_tubaeformis')!;

const TODAY = '2026-10-01';

/** 30 past days + 8 forecast days with a big rain `rainDaysAgo` days before today. */
function makeWeather(opts: { rainDaysAgo?: number | null; rainMm?: number; soil?: number; tMin?: number; drizzle?: number; wind?: number } = {}): DailyWeather[] {
  const { rainDaysAgo = 11, rainMm = 30, soil = 14, tMin = 6, drizzle = 1.5, wind = 15 } = opts;
  const days: DailyWeather[] = [];
  for (let k = -30; k <= 7; k++) {
    days.push({
      date: addDays(TODAY, k),
      precipMm: rainDaysAgo != null && k === -rainDaysAgo ? rainMm : drizzle,
      tMeanC: soil + 1,
      tMinC: tMin,
      soilTempC: soil,
      soilMoisture: 0.3,
      et0Mm: 1,
      windMaxKmh: wind,
      forecast: k > 0,
    });
  }
  return days;
}

const goodHabitat: HabitatCell = {
  arbres: { chataignier: 0.6, chene: 0.4 },
  roche: 'siliceux',
  ph: 5,
  altitude: 450,
  pente: 10,
  exposition: 180,
  lisiere: false,
  latitude: 45.5,
};

describe('utils', () => {
  it('trapezoid', () => {
    expect(trapezoid(5, 0, 10, 20, 30)).toBeCloseTo(0.5);
    expect(trapezoid(15, 0, 10, 20, 30)).toBe(1);
    expect(trapezoid(40, 0, 10, 20, 30)).toBe(0);
  });
  it('dayOfYear / addDays', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-12-31')).toBe(365);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
});

describe('species.json', () => {
  it('every group references existing species', () => {
    for (const g of GROUPS) for (const id of g.especes) expect(SPECIES.some((s) => s.id === id)).toBe(true);
  });
  it('contains the 12 starting species', () => {
    expect(SPECIES).toHaveLength(12);
  });
});

describe('weather indicators', () => {
  it('uses only the days before the target day', () => {
    const w = makeWeather({ rainDaysAgo: 11 });
    const i = w.findIndex((d) => d.date === TODAY);
    const ind = computeIndicators(w, i, 20);
    expect(ind.daysSinceGoodRain).toBe(11);
    expect(ind.rain30).toBeCloseTo(30 + 29 * 1.5, 1);
    // A rain in the future must not count for today.
    const w2 = makeWeather({ rainDaysAgo: null });
    w2[i + 2].precipMm = 50;
    expect(computeIndicators(w2, i, 20).daysSinceGoodRain).toBeNull();
    // …but it counts for a later target day (forecast mixed with observations).
    expect(computeIndicators(w2, i + 5, 20).daysSinceGoodRain).toBe(3);
  });

  it('counts frost nights and forecast days', () => {
    const w = makeWeather({ tMin: -3 });
    const i = w.length - 1;
    const ind = computeIndicators(w, i, 20);
    expect(ind.frostDays5).toBe(5);
    expect(ind.forecastDaysInWindow).toBe(7);
  });

  it('good rain 11 days ago scores higher than no rain', () => {
    const i = 30;
    const good = weatherFactor(edulis, computeIndicators(makeWeather(), i, 20));
    const dry = weatherFactor(edulis, computeIndicators(makeWeather({ rainDaysAgo: null, drizzle: 0 }), i, 20));
    expect(good.value).toBeGreaterThan(0.6);
    expect(dry.value).toBeLessThan(0.1);
    expect(good.reasons.some((r) => r.kind === 'plus' && r.text.includes('il y a 11 jours'))).toBe(true);
  });

  it('cold soil penalises cèpes but not chanterelle en tube', () => {
    const w = makeWeather({ soil: 6 });
    const ind = computeIndicators(w, 30, 15);
    expect(weatherFactor(edulis, ind).value).toBeLessThan(weatherFactor(tube, ind).value);
  });

  it('flags drying wind', () => {
    const r = weatherFactor(edulis, computeIndicators(makeWeather({ wind: 60 }), 30, 20));
    expect(r.reasons.some((x) => x.text.startsWith('Vent desséchant'))).toBe(true);
  });
});

describe('season', () => {
  it('cèpes in October = full season, in March = out of season', () => {
    expect(seasonFactor(edulis, '2026-10-01', 400, 46).value).toBeGreaterThan(0.9);
    expect(seasonFactor(edulis, '2026-03-15', 400, 46).value).toBe(0);
  });
  it('morels are spring mushrooms, later in the mountains', () => {
    expect(seasonFactor(morel, '2026-04-10', 200, 46).value).toBeGreaterThan(0.9);
    expect(seasonFactor(morel, '2026-03-10', 1000, 46).value).toBeLessThan(seasonFactor(morel, '2026-03-10', 200, 46).value);
  });
  it('handles seasons that cross New Year', () => {
    expect(seasonFactor(tube, '2027-01-05', 300, 46).value).toBeGreaterThan(0);
    expect(seasonFactor(tube, '2026-06-01', 300, 46).value).toBe(0);
  });
});

describe('habitat', () => {
  it('chestnut/oak on siliceous soil is great for cèpes', () => {
    const r = habitatFactor(edulis, goodHabitat);
    expect(r.value).toBeGreaterThan(0.8);
    expect(r.reasons[0].text).toBe('châtaigniers');
  });
  it('pure pine on limestone is poor for trompettes but good for lactaire délicieux', () => {
    const cell: HabitatCell = { ...goodHabitat, arbres: { pin: 1 }, roche: 'calcaire', ph: 7.8 };
    const trompette = SPECIES.find((s) => s.id === 'craterellus_cornucopioides')!;
    const lactaire = SPECIES.find((s) => s.id === 'lactarius_deliciosus')!;
    expect(habitatFactor(lactaire, cell).value).toBeGreaterThan(habitatFactor(trompette, cell).value);
  });
  it('mixed broadleaves are « moyennement favorables » for chanterelle en tube, not « absent »', () => {
    const r = habitatFactor(tube, { ...goodHabitat, arbres: { feuillus_mixtes: 1 } });
    expect(r.reasons[0]).toMatchObject({ kind: 'info' });
    expect(r.reasons[0].text).toMatch(/moyennement favorables/);
  });
  it('unknown trees stay neutral and say so', () => {
    const r = habitatFactor(edulis, { ...goodHabitat, arbres: {} });
    expect(r.value).toBeCloseTo(0.5, 1);
    expect(r.reasons.some((x) => x.kind === 'info')).toBe(true);
  });
  it('altitude out of range gives 0', () => {
    expect(habitatFactor(SPECIES.find((s) => s.id === 'boletus_aereus')!, { ...goodHabitat, altitude: 1600 }).value).toBe(0);
  });
});

describe('score', () => {
  it('combines factors into 0–100 with 3–5 reasons', () => {
    const r = scoreSpecies({ species: edulis, habitat: goodHabitat, weather: makeWeather(), date: TODAY, today: TODAY });
    expect(r.score).toBeGreaterThanOrEqual(50);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.reasons.length).toBeGreaterThanOrEqual(3);
    expect(r.reasons.length).toBeLessThanOrEqual(5);
    expect(r.confidence).toBe('bonne');
  });

  it('confidence drops with the forecast horizon', () => {
    const r = scoreSpecies({ species: edulis, habitat: goodHabitat, weather: makeWeather(), date: addDays(TODAY, 6), today: TODAY });
    expect(r.confidence).not.toBe('bonne');
  });

  it('group score is the best of its species and the week has 8 days', () => {
    const cepes = groupById('cepes')!;
    const g = scoreGroup(cepes, SPECIES, { habitat: goodHabitat, weather: makeWeather(), date: TODAY, today: TODAY });
    for (const id of cepes.especes) {
      const s = scoreSpecies({ species: SPECIES.find((x) => x.id === id)!, habitat: goodHabitat, weather: makeWeather(), date: TODAY, today: TODAY });
      expect(g.score).toBeGreaterThanOrEqual(s.score);
    }
    expect(scoreWeek(cepes, SPECIES, { habitat: goodHabitat, weather: makeWeather(), today: TODAY })).toHaveLength(8);
  });

  it('writes a simple French sentence', () => {
    const cepes = groupById('cepes')!;
    const week = scoreWeek(cepes, SPECIES, { habitat: goodHabitat, weather: makeWeather(), today: TODAY });
    expect(summarySentence(cepes, week, TODAY)).toMatch(/conditions pour les cèpes/);
    expect(summarySentence(cepes, [], TODAY)).toMatch(/indisponible/);
  });

  it('topReasons removes duplicates and sorts by weight', () => {
    const r = topReasons([
      { kind: 'plus', text: 'a', weight: 1 },
      { kind: 'plus', text: 'b', weight: 5 },
      { kind: 'plus', text: 'b', weight: 5 },
    ]);
    expect(r.map((x) => x.text)).toEqual(['b', 'a']);
  });
});
