/** Small numeric helpers. */

export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/**
 * Trapezoid membership: 0 below `a`, ramps to 1 between `a` and `b`,
 * stays 1 until `c`, ramps down to 0 at `d`.
 */
export function trapezoid(x: number, a: number, b: number, c: number, d: number): number {
  if (x <= a || x >= d) return x === b || x === c ? 1 : 0;
  if (x < b) return (x - a) / (b - a);
  if (x <= c) return 1;
  return (d - x) / (d - c);
}

/** Day of year, 1-based, from an ISO date (YYYY-MM-DD), in UTC to avoid timezone drift. */
export function dayOfYear(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const start = Date.UTC(y, 0, 1);
  const now = Date.UTC(y, m - 1, d);
  return Math.floor((now - start) / 86_400_000) + 1;
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

export const sum = (xs: number[]): number => xs.reduce((s, x) => s + x, 0);

export const mean = (xs: number[]): number | null => (xs.length ? sum(xs) / xs.length : null);

export const round = (x: number, digits = 0): number => {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
};
