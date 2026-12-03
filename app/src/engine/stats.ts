/** Statistics on my finds (pure functions). */

export interface FindLike {
  date: string; // YYYY-MM-DD
  groupId: string;
  quantity: 'quelques' | 'un panier' | 'beaucoup';
  rain30?: number | null;
  rain15?: number | null;
  soilTemp?: number | null;
}

export const QUANTITY_RANK: Record<FindLike['quantity'], number> = { quelques: 0, 'un panier': 1, beaucoup: 2 };
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Finds per month (weighted: quelques 1, panier 2, beaucoup 3). */
export function byMonth(finds: FindLike[], groupId?: string): { month: string; count: number; weight: number }[] {
  const out = MONTHS.map((m) => ({ month: m, count: 0, weight: 0 }));
  for (const f of finds) {
    if (groupId && f.groupId !== groupId) continue;
    const m = Number(f.date.slice(5, 7)) - 1;
    out[m].count++;
    out[m].weight += 1 + QUANTITY_RANK[f.quantity];
  }
  return out;
}

export function bestPeriod(finds: FindLike[], groupId?: string): string | null {
  const months = byMonth(finds, groupId);
  const max = Math.max(...months.map((m) => m.weight));
  if (max === 0) return null;
  return months.filter((m) => m.weight === max).map((m) => m.month).join(', ');
}

/** Per-year season summary: first and last find, number of outings. */
export function seasons(finds: FindLike[]): { year: string; first: string; last: string; count: number }[] {
  const by = new Map<string, FindLike[]>();
  for (const f of finds) by.set(f.date.slice(0, 4), [...(by.get(f.date.slice(0, 4)) ?? []), f]);
  return [...by.entries()]
    .map(([year, fs]) => {
      const dates = fs.map((f) => f.date).sort();
      return { year, first: dates[0], last: dates[dates.length - 1], count: fs.length };
    })
    .sort((a, b) => b.year.localeCompare(a.year));
}

/** Median of the weather before my finds (what "my" good conditions look like). */
export function typicalConditions(finds: FindLike[]): { rain15: number | null; rain30: number | null; soilTemp: number | null } {
  const med = (xs: number[]) => {
    if (xs.length === 0) return null;
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const pick = (k: 'rain15' | 'rain30' | 'soilTemp') => finds.map((f) => f[k]).filter((x): x is number => typeof x === 'number');
  return { rain15: med(pick('rain15')), rain30: med(pick('rain30')), soilTemp: med(pick('soilTemp')) };
}
