import type { DailyWeather, FactorResult, Reason, Species } from './types';
import { clamp01, mean, round, sum, trapezoid } from './util';

/** Indicators computed for target day `i` using ONLY days up to and including `i`. */
export interface WeatherIndicators {
  rain7: number;
  rain15: number;
  rain30: number;
  /** days since the last "good rain" (2-day total ≥ species trigger); null = none in the window */
  daysSinceGoodRain: number | null;
  goodRainMm: number | null;
  soilTemp: number | null;
  /** true when soilTemp is estimated from air temperature */
  soilTempEstimated: boolean;
  frostDays5: number;
  windMax3: number | null;
  waterBalance15: number | null; // rain15 - ET0 15
  /** number of forecast (not yet observed) days inside the 30-day window */
  forecastDaysInWindow: number;
  /** number of days of history available before the target day (max 30) */
  historyDays: number;
}

const val = (x: number | null | undefined): number => (x == null || Number.isNaN(x) ? 0 : x);

export function computeIndicators(days: DailyWeather[], i: number, triggerMm: number): WeatherIndicators {
  if (i < 0 || i >= days.length) throw new RangeError(`day index ${i} out of range`);
  const window = (n: number) => days.slice(Math.max(0, i - n + 1), i + 1);
  const w30 = window(30);

  let daysSinceGoodRain: number | null = null;
  let goodRainMm: number | null = null;
  for (let j = i; j >= Math.max(1, i - 44); j--) {
    const twoDay = val(days[j].precipMm) + val(days[j - 1].precipMm);
    if (twoDay >= triggerMm) {
      // Date the event on the wetter of the two days.
      const eventDay = val(days[j - 1].precipMm) > val(days[j].precipMm) ? j - 1 : j;
      daysSinceGoodRain = i - eventDay;
      goodRainMm = round(twoDay);
      break;
    }
  }

  const last5 = window(5);
  const soilVals = last5.map((d) => d.soilTempC).filter((x): x is number => x != null);
  const airVals = last5.map((d) => d.tMeanC).filter((x): x is number => x != null);
  const soilTempEstimated = soilVals.length === 0;
  // Without soil data, the soil is roughly the air temperature smoothed (crude, flagged as estimated).
  const soilTemp = soilTempEstimated ? mean(airVals) : mean(soilVals);

  const et0 = window(15).map((d) => d.et0Mm);
  const waterBalance15 = et0.every((x) => x == null) ? null : sum(window(15).map((d) => val(d.precipMm))) - sum(et0.map(val));

  const wind = window(3).map((d) => d.windMaxKmh).filter((x): x is number => x != null);

  return {
    rain7: round(sum(window(7).map((d) => val(d.precipMm))), 1),
    rain15: round(sum(window(15).map((d) => val(d.precipMm))), 1),
    rain30: round(sum(w30.map((d) => val(d.precipMm))), 1),
    daysSinceGoodRain,
    goodRainMm,
    soilTemp: soilTemp == null ? null : round(soilTemp, 1),
    soilTempEstimated,
    frostDays5: last5.filter((d) => d.tMinC != null && d.tMinC < -1).length,
    windMax3: wind.length ? Math.max(...wind) : null,
    waterBalance15: waterBalance15 == null ? null : round(waterBalance15),
    forecastDaysInWindow: w30.filter((d) => d.forecast).length,
    historyDays: w30.length - 1,
  };
}

/** How favourable the timing since the last good rain is (the "flush"). */
function flushFactor(ind: WeatherIndicators, sp: Species): number {
  const [dmin, dmax] = sp.meteo.delaiPousseJours;
  const d = ind.daysSinceGoodRain;
  if (d == null) return 0.1;
  if (d < dmin) return 0.25 + 0.6 * (d / dmin); // mycelium is starting
  if (d <= dmax) return 1;
  // After the expected window the flush fades; slower when the soil stays wet.
  const fade = dmax; // days to fall to the floor
  return Math.max(0.2, 1 - (0.8 * (d - dmax)) / fade);
}

export function weatherFactor(sp: Species, ind: WeatherIndicators): FactorResult {
  const reasons: Reason[] = [];
  const [tMin, tLow, tHigh, tMax] = sp.meteo.tempSol;

  const flush = flushFactor(ind, sp);
  const [dmin, dmax] = sp.meteo.delaiPousseJours;
  if (ind.daysSinceGoodRain == null) {
    reasons.push({ kind: 'moins', text: 'Pas de bonne pluie depuis plus de 6 semaines', weight: 9 });
  } else {
    const ago = ind.daysSinceGoodRain === 0 ? "aujourd'hui" : `il y a ${ind.daysSinceGoodRain} jour${ind.daysSinceGoodRain > 1 ? 's' : ''}`;
    const inWindow = ind.daysSinceGoodRain >= dmin && ind.daysSinceGoodRain <= dmax;
    reasons.push({
      kind: inWindow ? 'plus' : ind.daysSinceGoodRain < dmin ? 'info' : 'moins',
      text: inWindow
        ? `${ind.goodRainMm} mm de pluie ${ago} : bon délai de pousse`
        : ind.daysSinceGoodRain < dmin
          ? `${ind.goodRainMm} mm de pluie ${ago} : pousse attendue dans ${dmin - ind.daysSinceGoodRain} à ${dmax - ind.daysSinceGoodRain} jours`
          : `Dernière bonne pluie ${ago} : la pousse s'essouffle`,
      weight: inWindow ? 8 : 6,
    });
  }

  const moisture = clamp01(ind.rain30 / sp.meteo.pluie30jIdealMm);
  let dryness = 1;
  if (ind.waterBalance15 != null && ind.waterBalance15 < -20) dryness = Math.max(0.5, 1 + (ind.waterBalance15 + 20) / 80);
  if (moisture >= 0.9) reasons.push({ kind: 'plus', text: `${Math.round(ind.rain30)} mm de pluie en 30 jours : sol bien humide`, weight: 5 });
  else if (moisture < 0.5) reasons.push({ kind: 'moins', text: `Seulement ${Math.round(ind.rain30)} mm de pluie en 30 jours`, weight: 6 });
  if (dryness < 0.9) reasons.push({ kind: 'moins', text: 'Évaporation forte : le sol sèche vite', weight: 4 });

  let temp = 0.6; // unknown temperature → neutral-ish
  if (ind.soilTemp != null) {
    temp = Math.max(0.05, trapezoid(ind.soilTemp, tMin, tLow, tHigh, tMax));
    const label = ind.soilTempEstimated ? `Air autour de ${Math.round(ind.soilTemp)} °C` : `Sol à ${Math.round(ind.soilTemp)} °C`;
    if (temp >= 0.8) reasons.push({ kind: 'plus', text: `${label} : idéal`, weight: 5 });
    else if (ind.soilTemp < tLow) reasons.push({ kind: 'moins', text: `${label} : ${temp >= 0.5 ? 'un peu frais' : 'trop froid'}`, weight: temp >= 0.5 ? 3 : 6 });
    else reasons.push({ kind: 'moins', text: `${label} : ${temp >= 0.5 ? 'un peu chaud' : 'trop chaud'}`, weight: temp >= 0.5 ? 3 : 6 });
  }

  const frostSensitivity = tMin <= 4 ? 0.1 : 0.25;
  const frost = Math.max(0.2, 1 - frostSensitivity * ind.frostDays5);
  if (ind.frostDays5 > 0) reasons.push({ kind: 'moins', text: `Gel ${ind.frostDays5} nuit${ind.frostDays5 > 1 ? 's' : ''} sur les 5 dernières`, weight: 5 });

  let wind = 1;
  if (ind.windMax3 != null && ind.windMax3 > sp.meteo.ventMaxKmh) {
    wind = 0.8;
    reasons.push({ kind: 'moins', text: `Vent desséchant (${Math.round(ind.windMax3)} km/h)`, weight: 3 });
  }

  const value = clamp01(flush * (0.35 + 0.65 * moisture) * dryness * temp * frost * wind);
  return { value, reasons };
}
