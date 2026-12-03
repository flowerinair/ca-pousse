import { describe, expect, it } from 'vitest';
import type { DailyWeather } from '../../engine/types';
import { addDays } from '../../engine/util';
import type { Find } from '../../services/journal';
import { coinsFrom, learningSentence } from '../learning';

function weather(end: string, rainDaysAgo: number, soil: number, extra = 0): DailyWeather[] {
  const out: DailyWeather[] = [];
  for (let k = -30; k <= extra; k++)
    out.push({ date: addDays(end, k), precipMm: k === -rainDaysAgo ? 30 : 1, tMeanC: soil, tMinC: 5, soilTempC: soil, soilMoisture: 0.3, et0Mm: 1, windMaxKmh: 10, forecast: k > 0 });
  return out;
}
const find = (p: Partial<Find>): Find => ({ id: Math.random().toString(), createdAt: '', date: '2026-10-12', lat: 45.3, lon: 1.8, accuracyM: 10, groupId: 'cepes', quantity: 'beaucoup', note: '', weatherStatus: 'ok', ...p });

describe('mes coins qui apprennent', () => {
  it('compares current weather to my past outings of the same group', () => {
    const finds = [find({ weather: weather('2026-10-12', 10, 13) })];
    const now = weather('2027-10-05', 11, 13, 7);
    expect(learningSentence(finds, 'cepes', now, '2027-10-05')).toMatch(/belle sortie du 12 octobre/);
    expect(learningSentence(finds, 'girolle', now, '2027-10-05')).toBeNull();
    expect(learningSentence(finds, 'cepes', weather('2027-07-05', 40, 22), '2027-07-05')).toBeNull();
  });
  it('groups nearby finds into coins, best first', () => {
    const coins = coinsFrom([
      find({ date: '2026-09-01', quantity: 'quelques', lat: 46, lon: 2 }),
      find({ date: '2026-10-01', lat: 45.3, lon: 1.8 }),
      find({ date: '2026-10-08', lat: 45.3005, lon: 1.8005, groupId: 'girolle' }),
      find({ lat: null, lon: null }),
    ]);
    expect(coins).toHaveLength(2);
    expect(coins[0].finds).toHaveLength(2);
    expect(coins[0].groups).toEqual(['cepes', 'girolle']);
    expect(coins[0].last).toBe('2026-10-08');
  });
});
