/**
 * « Mes coins qui apprennent » : compare the weather leading up to a day with the weather that
 * preceded my best finds. Pure functions, unit-tested.
 */
import type { DailyWeather } from './types';
import { computeIndicators } from './weather';

export interface WeatherSignature {
  rain7: number;
  rain15: number;
  rain30: number;
  daysSinceGoodRain: number; // capped at 45
  soilTemp: number | null;
}

export function signatureAt(series: DailyWeather[], date: string, triggerMm = 15): WeatherSignature | null {
  const i = series.findIndex((d) => d.date === date);
  if (i < 0) return null;
  const ind = computeIndicators(series, i, triggerMm);
  return { rain7: ind.rain7, rain15: ind.rain15, rain30: ind.rain30, daysSinceGoodRain: ind.daysSinceGoodRain ?? 45, soilTemp: ind.soilTemp };
}

/** Typical spread of each indicator, used to normalise differences. */
const SCALE = { rain7: 20, rain15: 30, rain30: 45, daysSinceGoodRain: 7, soilTemp: 3 };
const WEIGHT = { rain7: 1, rain15: 1, rain30: 1.2, daysSinceGoodRain: 1.5, soilTemp: 1.3 };

/** 0–100: 100 = identical conditions. */
export function similarity(a: WeatherSignature, b: WeatherSignature): number {
  let sum = 0;
  let wsum = 0;
  for (const k of Object.keys(SCALE) as (keyof typeof SCALE)[]) {
    const va = a[k];
    const vb = b[k];
    if (va == null || vb == null) continue;
    const d = (va - vb) / SCALE[k];
    sum += WEIGHT[k] * d * d;
    wsum += WEIGHT[k];
  }
  if (wsum === 0) return 0;
  return Math.round(100 * Math.exp(-sum / wsum / 2));
}

export interface PastOuting {
  date: string;
  quantityRank: number; // 0 quelques, 1 un panier, 2 beaucoup
  signature: WeatherSignature;
}

/** Best match among past outings (ties → bigger harvest, then more recent). */
export function closestOuting(current: WeatherSignature, outings: PastOuting[], minSimilarity = 70) {
  let best: { outing: PastOuting; score: number } | null = null;
  for (const o of outings) {
    const s = similarity(current, o.signature);
    if (s < minSimilarity) continue;
    if (!best || s + 3 * o.quantityRank > best.score + 3 * best.outing.quantityRank || (s === best.score && o.date > best.outing.date)) best = { outing: o, score: s };
  }
  return best;
}

export function frenchDate(iso: string): string {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

export function outingSentence(match: { outing: PastOuting; score: number } | null): string | null {
  if (!match) return null;
  const adj = match.outing.quantityRank >= 1 ? 'ta belle sortie' : 'ta sortie';
  return `Conditions proches de ${adj} du ${frenchDate(match.outing.date)} (ressemblance ${match.score} %).`;
}
