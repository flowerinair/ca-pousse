import type { FactorResult, Species } from './types';
import { dayOfYear, trapezoid } from './util';

const REF_ALTITUDE = 200;
const REF_LATITUDE = 46;
/** days of shift per degree of latitude away from 46°N (same direction as altitude) */
const DAYS_PER_LAT_DEGREE = 1.5;

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function doyToLabel(doy: number): string {
  const d = new Date(Date.UTC(2025, 0, ((doy - 1 + 365) % 365) + 1));
  const day = d.getUTCDate();
  const part = day <= 10 ? 'début' : day <= 20 ? 'mi' : 'fin';
  return `${part} ${MONTHS[d.getUTCMonth()]}`;
}

/**
 * Shifted day of year: a mountain or northern site behaves as if it were
 * `shift` days later in the year (autumn species) or earlier (spring species,
 * negative decalageAltitude).
 */
export function effectiveDayOfYear(isoDate: string, sp: Species, altitude: number | null, latitude: number): number {
  const alt = altitude ?? REF_ALTITUDE;
  const sign = Math.sign(sp.saison.decalageAltitude) || 1;
  const shift = (sp.saison.decalageAltitude * (alt - REF_ALTITUDE)) / 100 + sign * DAYS_PER_LAT_DEGREE * (latitude - REF_LATITUDE);
  return dayOfYear(isoDate) + shift;
}

export function seasonFactor(sp: Species, isoDate: string, altitude: number | null, latitude: number): FactorResult {
  let { debut, picDebut, picFin, fin } = sp.saison;
  let doy = effectiveDayOfYear(isoDate, sp, altitude, latitude);

  // Unwrap seasons that cross New Year (e.g. chanterelle en tube: Sept → mid-January).
  if (fin < debut) {
    if (picDebut < debut) picDebut += 365;
    if (picFin < debut) picFin += 365;
    fin += 365;
    if (doy < debut - 60) doy += 365;
  }
  if (doy > fin + 60 && fin <= 365) doy -= 365;

  const inSeason = doy > debut && doy < fin;
  const value = inSeason ? 0.15 + 0.85 * trapezoid(doy, debut, picDebut, picFin, fin) : 0;
  const reasons: FactorResult['reasons'] = [];
  const window = `${doyToLabel(picDebut)} → ${doyToLabel(picFin)}`;

  if (!inSeason) {
    reasons.push({ kind: 'moins', text: `Hors saison (meilleure période : ${window})`, weight: 10 });
  } else if (doy >= picDebut && doy <= picFin) {
    reasons.push({ kind: 'plus', text: `En pleine saison (${window})`, weight: 3 });
  } else if (doy < picDebut) {
    reasons.push({ kind: 'info', text: `Début de saison (pic attendu ${doyToLabel(picDebut)})`, weight: 2 });
  } else {
    reasons.push({ kind: 'moins', text: `Fin de saison`, weight: 3 });
  }
  return { value, reasons };
}
