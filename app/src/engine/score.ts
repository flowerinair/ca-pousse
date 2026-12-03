import { combine } from './calibration';
import { habitatFactor } from './habitat';
import { seasonFactor } from './season';
import type { Confidence, DailyWeather, HabitatCell, Reason, ScoreResult, Species, SpeciesGroup } from './types';
import { addDays } from './util';
import { computeIndicators, weatherFactor } from './weather';

export interface ScoreInput {
  species: Species;
  habitat: HabitatCell;
  /** Daily weather for the cell, sorted by date: ~30 past days + forecast days. */
  weather: DailyWeather[];
  /** Target date (YYYY-MM-DD); must be present in `weather`. */
  date: string;
  /** Today's date, used to know how far ahead the forecast is. */
  today: string;
}

function horizonDays(today: string, date: string): number {
  const a = Date.parse(today + 'T00:00:00Z');
  const b = Date.parse(date + 'T00:00:00Z');
  return Math.round((b - a) / 86_400_000);
}

export function confidenceFor(horizon: number, habitatKnown: boolean, historyDays: number, soilTempEstimated: boolean): Confidence {
  let points = 3;
  if (horizon >= 2) points -= 1;
  if (horizon >= 5) points -= 1;
  if (!habitatKnown) points -= 1;
  if (historyDays < 20) points -= 1;
  if (soilTempEstimated) points -= 0.5;
  return points >= 2.5 ? 'bonne' : points >= 1.5 ? 'moyenne' : 'faible';
}

/** Pick the 3–5 most important reasons, positives and negatives mixed. */
export function topReasons(all: Reason[], max = 5): Reason[] {
  const seen = new Set<string>();
  return [...all]
    .sort((a, b) => b.weight - a.weight)
    .filter((r) => (seen.has(r.text) ? false : (seen.add(r.text), true)))
    .slice(0, max);
}

export function scoreSpecies(input: ScoreInput): ScoreResult {
  const { species, habitat, weather, date, today } = input;
  const i = weather.findIndex((d) => d.date === date);
  if (i < 0) throw new Error(`No weather for ${date}`);

  const h = habitatFactor(species, habitat);
  const s = seasonFactor(species, date, habitat.altitude, habitat.latitude);
  const ind = computeIndicators(weather, i, species.meteo.pluieDeclencheurMm);
  const w = weatherFactor(species, ind);

  const score = Math.round(100 * combine(h.value, s.value, w.value));
  const habitatKnown = Object.keys(habitat.arbres).length > 0;
  return {
    speciesId: species.id,
    date,
    score,
    habitat: h,
    saison: s,
    meteo: w,
    confidence: confidenceFor(horizonDays(today, date), habitatKnown, ind.historyDays, ind.soilTempEstimated),
    reasons: topReasons([...h.reasons, ...s.reasons, ...w.reasons]),
  };
}

/** Group score (e.g. "Cèpes") = best species of the group for that day. */
export function scoreGroup(group: SpeciesGroup, all: Species[], input: Omit<ScoreInput, 'species'>): ScoreResult {
  const members = all.filter((sp) => group.especes.includes(sp.id));
  if (members.length === 0) throw new Error(`Empty group ${group.id}`);
  return members.map((species) => scoreSpecies({ ...input, species })).reduce((best, r) => (r.score > best.score ? r : best));
}

/** Scores for today … today+N (N = 7 by default). Days missing from the weather are skipped. */
export function scoreWeek(group: SpeciesGroup, all: Species[], input: Omit<ScoreInput, 'species' | 'date'>, days = 7): ScoreResult[] {
  const out: ScoreResult[] = [];
  for (let k = 0; k <= days; k++) {
    const date = addDays(input.today, k);
    if (input.weather.some((d) => d.date === date)) out.push(scoreGroup(group, all, { ...input, date }));
  }
  return out;
}

export function scoreLabel(score: number): string {
  if (score >= 70) return 'Très bonnes conditions';
  if (score >= 50) return 'Bonnes conditions';
  if (score >= 30) return 'Conditions moyennes';
  if (score >= 10) return 'Peu favorable';
  return 'Défavorable';
}

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function whenLabel(today: string, date: string): string {
  const k = horizonDays(today, date);
  if (k === 0) return "aujourd'hui";
  if (k === 1) return 'demain';
  const wd = new Date(date + 'T12:00:00Z').getUTCDay();
  if ((wd === 6 || wd === 0) && k <= 7) return 'ce week-end';
  return WEEKDAYS[wd];
}

/** One simple sentence such as « Bonnes conditions pour les cèpes ce week-end ». */
export function summarySentence(group: SpeciesGroup, week: ScoreResult[], today: string): string {
  if (week.length === 0) return 'Météo indisponible pour le moment.';
  const best = week.reduce((b, r) => (r.score > b.score ? r : b));
  if (best.score < 10) return `Peu de chances pour ${group.phrase} cette semaine.`;
  return `${scoreLabel(best.score)} pour ${group.phrase} ${whenLabel(today, best.date)}.`;
}
