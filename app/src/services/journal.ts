/**
 * Picking journal (carnet de cueillette): finds saved on the phone, encrypted, works offline.
 * When the network comes back, the 30 days of weather before each find are attached.
 */
import type { DailyWeather } from '../engine/types';
import { getEncrypted, idbKeys, putEncrypted, idbDelete } from './db';
import { parseLocation, snapToWeatherCell } from './openMeteo';

export interface Find {
  id: string;
  createdAt: string; // ISO datetime
  date: string; // YYYY-MM-DD (Paris)
  lat: number | null;
  lon: number | null;
  accuracyM: number | null;
  groupId: string;
  quantity: 'quelques' | 'un panier' | 'beaucoup';
  note: string;
  /** small JPEG data URL (resized) */
  photo?: string;
  weather?: DailyWeather[];
  weatherStatus: 'pending' | 'ok' | 'unavailable';
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveFind(f: Find): Promise<void> {
  await putEncrypted('finds', f.id, f);
}

export async function deleteFind(id: string): Promise<void> {
  await idbDelete('finds', id);
}

export async function listFinds(): Promise<Find[]> {
  const keys = (await idbKeys('finds')) as string[];
  const all = await Promise.all(keys.map((k) => getEncrypted<Find>('finds', k)));
  return (all.filter(Boolean) as Find[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Open-Meteo URL for the 30 days before (and including) a date at a position. */
export function weatherUrlForFind(lat: number, lon: number, date: string): string {
  const end = new Date(date + 'T12:00:00Z');
  const start = new Date(end.getTime() - 30 * 86_400_000);
  const ageDays = (Date.now() - end.getTime()) / 86_400_000;
  // The forecast API keeps ~3 months of past days; older finds use the archive.
  const base = ageDays < 80 ? 'https://api.open-meteo.com/v1/forecast' : 'https://archive-api.open-meteo.com/v1/archive';
  const c = snapToWeatherCell({ lat, lon });
  const p = new URLSearchParams({
    latitude: c.lat.toFixed(3),
    longitude: c.lon.toFixed(3),
    daily: 'precipitation_sum,temperature_2m_mean,temperature_2m_min,et0_fao_evapotranspiration,wind_speed_10m_max',
    hourly: 'soil_temperature_6cm,soil_moisture_3_to_9cm',
    start_date: start.toISOString().slice(0, 10),
    end_date: date,
    timezone: 'Europe/Paris',
  });
  return `${base}?${p.toString()}`;
}

/** Attach weather to finds that do not have it yet. Returns how many were updated. */
export async function attachPendingWeather(fetchImpl: typeof fetch = fetch): Promise<number> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  let updated = 0;
  for (const f of await listFinds()) {
    if (f.weatherStatus !== 'pending' || f.lat == null || f.lon == null) continue;
    try {
      const res = await fetchImpl(weatherUrlForFind(f.lat, f.lon, f.date));
      if (!res.ok) {
        if (res.status === 400) await saveFind({ ...f, weatherStatus: 'unavailable' });
        continue;
      }
      const weather = parseLocation(await res.json(), f.date);
      await saveFind({ ...f, weather, weatherStatus: 'ok' });
      updated++;
    } catch {
      /* still offline: try later */
    }
  }
  return updated;
}

/** Export everything as a JSON file the user keeps (backup / transfer). */
export async function exportJson(): Promise<string> {
  return JSON.stringify({ app: 'ca-pousse', exportedAt: new Date().toISOString(), finds: await listFinds() }, null, 2);
}

/** Resize a picked photo to a small JPEG so the journal stays light. */
export async function resizePhoto(file: Blob, maxSide = 900): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.75);
}

export async function rainBefore(f: Find, days: number): Promise<number | null> {
  if (!f.weather) return null;
  const last = f.weather.slice(-days);
  return Math.round(last.reduce((s, d) => s + (d.precipMm ?? 0), 0));
}
