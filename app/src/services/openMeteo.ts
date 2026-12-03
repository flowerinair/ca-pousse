/**
 * Open-Meteo client (free, non-commercial use, CC BY 4.0 — attribution shown in the app).
 * One request returns, for each weather cell, the PAST 30 days + the next 8 days,
 * so the score of each day is computed from the days before it.
 */
import type { DailyWeather } from '../engine/types';

export const PAST_DAYS = 30;
export const FORECAST_DAYS = 8;
const BASE = 'https://api.open-meteo.com/v1/forecast';

export interface LatLon {
  lat: number;
  lon: number;
}

/** Snap a position to the ~3 km weather grid (0.03°) so nearby requests share the cache. */
export function snapToWeatherCell(p: LatLon, step = 0.03): LatLon {
  const snap = (x: number) => Math.round(Math.round(x / step) * step * 1000) / 1000;
  return { lat: snap(p.lat), lon: snap(p.lon) };
}

export function buildUrl(cells: LatLon[]): string {
  const params = new URLSearchParams({
    latitude: cells.map((c) => c.lat.toFixed(3)).join(','),
    longitude: cells.map((c) => c.lon.toFixed(3)).join(','),
    daily: 'precipitation_sum,temperature_2m_mean,temperature_2m_min,et0_fao_evapotranspiration,wind_speed_10m_max',
    hourly: 'soil_temperature_6cm,soil_moisture_3_to_9cm',
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
    timezone: 'Europe/Paris',
  });
  return `${BASE}?${params.toString()}`;
}

interface OpenMeteoLocation {
  daily?: Record<string, (number | null)[] | string[]>;
  hourly?: Record<string, (number | null)[] | string[]>;
}

const num = (arr: unknown, i: number): number | null => {
  const v = Array.isArray(arr) ? arr[i] : null;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Parse one location of the Open-Meteo answer into daily records. `today` = YYYY-MM-DD (Europe/Paris). */
export function parseLocation(loc: OpenMeteoLocation, today: string): DailyWeather[] {
  const daily = loc.daily ?? {};
  const dates = (daily.time as string[] | undefined) ?? [];

  // Hourly soil values → daily means.
  const soilT = new Map<string, number[]>();
  const soilM = new Map<string, number[]>();
  const hTimes = (loc.hourly?.time as string[] | undefined) ?? [];
  hTimes.forEach((t, i) => {
    const day = t.slice(0, 10);
    const st = num(loc.hourly?.soil_temperature_6cm, i);
    const sm = num(loc.hourly?.soil_moisture_3_to_9cm, i);
    if (st != null) soilT.set(day, [...(soilT.get(day) ?? []), st]);
    if (sm != null) soilM.set(day, [...(soilM.get(day) ?? []), sm]);
  });
  const avg = (xs?: number[]) => (xs && xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  return dates.map((date, i) => ({
    date,
    precipMm: num(daily.precipitation_sum, i),
    tMeanC: num(daily.temperature_2m_mean, i),
    tMinC: num(daily.temperature_2m_min, i),
    soilTempC: avg(soilT.get(date)),
    soilMoisture: avg(soilM.get(date)),
    et0Mm: num(daily.et0_fao_evapotranspiration, i),
    windMaxKmh: num(daily.wind_speed_10m_max, i),
    forecast: date > today,
  }));
}

export function parseResponse(json: unknown, today: string): DailyWeather[][] {
  const list = Array.isArray(json) ? json : [json];
  return list.map((loc) => parseLocation(loc as OpenMeteoLocation, today));
}

/** Today's date in Europe/Paris as YYYY-MM-DD. */
export function parisToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

// --- simple in-memory + localStorage cache (3 h) -------------------------------------------
const CACHE_MS = 3 * 60 * 60 * 1000;
const memory = new Map<string, { at: number; data: DailyWeather[][] }>();

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export async function fetchWeather(cells: LatLon[], fetchImpl: typeof fetch = fetch): Promise<DailyWeather[][]> {
  const url = buildUrl(cells);
  const hit = memory.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  try {
    const stored = storage()?.getItem('om:' + url);
    if (stored) {
      const parsed = JSON.parse(stored) as { at: number; data: DailyWeather[][] };
      if (Date.now() - parsed.at < CACHE_MS) {
        memory.set(url, parsed);
        return parsed.data;
      }
    }
  } catch {
    /* cache is optional */
  }

  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Open-Meteo : erreur ${res.status}`);
  const data = parseResponse(await res.json(), parisToday());
  const entry = { at: Date.now(), data };
  memory.set(url, entry);
  try {
    storage()?.setItem('om:' + url, JSON.stringify(entry));
  } catch {
    /* quota or private mode: ignore */
  }
  return data;
}
