import { describe, expect, it } from 'vitest';
import { closestOuting, outingSentence, signatureAt, similarity } from '../similarity';
import { bestPeriod, byMonth, seasons, typicalConditions } from '../stats';
import type { DailyWeather } from '../types';
import { addDays } from '../util';

function series(end: string, rainDaysAgo: number, soil: number): DailyWeather[] {
  const out: DailyWeather[] = [];
  for (let k = -30; k <= 0; k++)
    out.push({ date: addDays(end, k), precipMm: k === -rainDaysAgo ? 30 : 1, tMeanC: soil, tMinC: 5, soilTempC: soil, soilMoisture: 0.3, et0Mm: 1, windMaxKmh: 10, forecast: false });
  return out;
}

describe('similarity', () => {
  it('identical conditions = 100, very different = low', () => {
    const a = signatureAt(series('2026-10-12', 10, 13), '2026-10-12')!;
    expect(similarity(a, a)).toBe(100);
    const b = signatureAt(series('2026-08-01', 40, 22), '2026-08-01')!;
    expect(similarity(a, b)).toBeLessThan(40);
  });

  it('finds the closest past outing and writes a sentence', () => {
    const now = signatureAt(series('2027-10-05', 11, 13), '2027-10-05')!;
    const outings = [
      { date: '2026-10-12', quantityRank: 2, signature: signatureAt(series('2026-10-12', 10, 13), '2026-10-12')! },
      { date: '2026-07-01', quantityRank: 0, signature: signatureAt(series('2026-07-01', 35, 21), '2026-07-01')! },
    ];
    const m = closestOuting(now, outings);
    expect(m?.outing.date).toBe('2026-10-12');
    expect(outingSentence(m)).toMatch(/belle sortie du 12 octobre/);
    expect(closestOuting(now, [outings[1]])).toBeNull();
  });
});

describe('stats', () => {
  const finds = [
    { date: '2025-09-20', groupId: 'cepes', quantity: 'beaucoup' as const, rain15: 40, rain30: 80, soilTemp: 14 },
    { date: '2025-10-02', groupId: 'cepes', quantity: 'quelques' as const, rain15: 20, rain30: 60, soilTemp: 12 },
    { date: '2026-10-10', groupId: 'girolle', quantity: 'un panier' as const, rain15: 30, rain30: 70, soilTemp: 13 },
  ];
  it('by month and best period', () => {
    expect(byMonth(finds)[8]).toMatchObject({ count: 1, weight: 3 });
    expect(byMonth(finds)[9]).toMatchObject({ count: 2, weight: 3 });
    expect(bestPeriod(finds, 'cepes')).toBe('sept.');
    expect(bestPeriod([], 'cepes')).toBeNull();
  });
  it('seasons and typical conditions', () => {
    expect(seasons(finds)).toEqual([
      { year: '2026', first: '2026-10-10', last: '2026-10-10', count: 1 },
      { year: '2025', first: '2025-09-20', last: '2025-10-02', count: 2 },
    ]);
    expect(typicalConditions(finds)).toEqual({ rain15: 30, rain30: 70, soilTemp: 13 });
  });
});
