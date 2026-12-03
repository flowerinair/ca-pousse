/**
 * « Télécharger cette zone » : keeps the map tiles (zoom 12–15), the forest map and the weather of
 * an area on the phone, so that the app works in the woods without network.
 * Tiles go to a dedicated cache that the service worker reads first and never trims.
 */
import { loadPref, savePref } from './device';

/** IGN « Plan IGN v2 » topographic tiles from the Géoplateforme (Licence Ouverte 2.0, no key). */
export const IGN_PLAN =
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/png';
export const ZONE_CACHE = 'cp-zone-v1';
const AVG_TILE_KB = 25;

export function tileUrl(z: number, x: number, y: number): string {
  return IGN_PLAN.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
}

export function lonLatToTile(lon: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return { x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y)) };
}

/** All tiles covering a square of ±radiusKm around a point, zoom zMin..zMax. */
export function tilesAround(lat: number, lon: number, radiusKm: number, zMin = 12, zMax = 15): { z: number; x: number; y: number }[] {
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  const out: { z: number; x: number; y: number }[] = [];
  for (let z = zMin; z <= zMax; z++) {
    const a = lonLatToTile(lon - dLon, lat + dLat, z);
    const b = lonLatToTile(lon + dLon, lat - dLat, z);
    for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) out.push({ z, x, y });
  }
  return out;
}

export function estimateMb(tiles: number): number {
  return Math.max(1, Math.round((tiles * AVG_TILE_KB) / 1024));
}

export interface SavedZone {
  lat: number;
  lon: number;
  radiusKm: number;
  tiles: number;
  savedAt: string;
}

export function savedZones(): SavedZone[] {
  return loadPref<SavedZone[]>('zones', []);
}

/** Downloads the tiles (6 at a time) and the extra files; calls onProgress(done, total). */
export async function downloadZone(
  center: { lat: number; lon: number },
  radiusKm: number,
  extraUrls: string[],
  onProgress: (done: number, total: number) => void,
  signal?: { cancelled: boolean },
): Promise<{ ok: number; failed: number }> {
  if (typeof caches === 'undefined') throw new Error('Ce navigateur ne permet pas le téléchargement hors réseau.');
  const cache = await caches.open(ZONE_CACHE);
  const urls = [...extraUrls, ...tilesAround(center.lat, center.lon, radiusKm).map((t) => tileUrl(t.z, t.x, t.y))];
  let done = 0;
  let ok = 0;
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < urls.length && !signal?.cancelled) {
      const url = urls[next++];
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { mode: 'cors' });
          if (!res.ok) throw new Error(String(res.status));
          await cache.put(url, res);
        }
        ok++;
      } catch {
        failed++;
      }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (!signal?.cancelled) {
    const zones = savedZones().filter((z) => Math.abs(z.lat - center.lat) > 0.01 || Math.abs(z.lon - center.lon) > 0.01);
    savePref('zones', [...zones, { lat: center.lat, lon: center.lon, radiusKm, tiles: urls.length, savedAt: new Date().toISOString() }]);
  }
  return { ok, failed };
}

/** Removes all downloaded zones. */
export async function clearZones(): Promise<void> {
  if (typeof caches !== 'undefined') await caches.delete(ZONE_CACHE);
  savePref('zones', []);
}
