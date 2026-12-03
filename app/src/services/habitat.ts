/**
 * Loads the pre-computed habitat grid of a département (built by pipeline/build_department.py)
 * and answers "what is the habitat of this cell?".
 * Binary layout: see pipeline/champi_pipeline/layers.py.
 */
import type { HabitatCell } from '../engine/types';

export interface HabitatClass {
  label: string;
  arbres: Record<string, number>;
}

export interface HabitatMeta {
  version: number;
  departement: string;
  nom: string;
  width: number;
  height: number;
  cellGround: number;
  bounds3857: [number, number, number, number]; // west, south, east, north
  corners: [number, number][]; // TL, TR, BR, BL (lon, lat)
  classes: HabitatClass[];
  stats?: { forestShare: number };
}

export interface HabitatIndexEntry {
  id: string;
  departement: string;
  nom: string;
  corners: [number, number][];
}

export const FLAG_LISIERE = 1;
export const FLAG_IN_DEP = 2;
export const FLAG_CLEARED = 4;
const ROCKS = [null, 'calcaire', 'siliceux', 'mixte'] as const;

export class HabitatGrid {
  readonly forest: Uint8Array;
  readonly rock: Uint8Array;
  readonly altitude: Uint16Array;
  readonly slope: Uint8Array;
  readonly aspect: Uint8Array;
  readonly flags: Uint8Array;

  readonly meta: HabitatMeta;

  constructor(meta: HabitatMeta, buf: ArrayBuffer) {
    this.meta = meta;
    const n = meta.width * meta.height;
    if (buf.byteLength !== n * 7) throw new Error(`Fichier d'habitat invalide (${buf.byteLength} octets, attendu ${n * 7})`);
    let o = 0;
    this.forest = new Uint8Array(buf, o, n);
    o += n;
    this.rock = new Uint8Array(buf, o, n);
    o += n;
    // Uint16Array needs 2-byte alignment: copy (2*n is always aligned after the copy).
    this.altitude = new Uint16Array(buf.slice(o, o + 2 * n));
    o += 2 * n;
    this.slope = new Uint8Array(buf, o, n);
    o += n;
    this.aspect = new Uint8Array(buf, o, n);
    o += n;
    this.flags = new Uint8Array(buf, o, n);
  }

  get width() {
    return this.meta.width;
  }
  get height() {
    return this.meta.height;
  }

  /** Cell index of a WGS84 position, or -1 when outside the grid. */
  indexOf(lat: number, lon: number): number {
    const [x, y] = lonLatTo3857(lon, lat);
    const [w, , e, n] = this.meta.bounds3857;
    const cell = (e - w) / this.meta.width;
    const col = Math.floor((x - w) / cell);
    const row = Math.floor((n - y) / cell);
    if (col < 0 || row < 0 || col >= this.meta.width || row >= this.meta.height) return -1;
    return row * this.meta.width + col;
  }

  /** WGS84 centre of a cell. */
  center(i: number): { lat: number; lon: number } {
    const [w, , e, n] = this.meta.bounds3857;
    const cell = (e - w) / this.meta.width;
    const col = i % this.meta.width;
    const row = Math.floor(i / this.meta.width);
    const [lon, lat] = mercatorToLonLat(w + (col + 0.5) * cell, n - (row + 0.5) * cell);
    return { lat, lon };
  }

  get classes() {
    return this.meta.classes;
  }

  rowLatitude(row: number): number {
    return this.center(row * this.meta.width).lat;
  }

  isForest(i: number): boolean {
    return this.forest[i] > 0;
  }

  cell(i: number): HabitatCell {
    const cls = this.meta.classes[this.forest[i]];
    const alt = this.altitude[i];
    const slope = this.slope[i];
    const aspect = this.aspect[i];
    return {
      arbres: this.forest[i] === 0 ? { prairie: 1 } : cls ? { ...cls.arbres } : {},
      roche: ROCKS[this.rock[i]] ?? null,
      ph: null,
      altitude: alt === 65535 ? null : alt,
      pente: slope === 255 ? null : slope,
      exposition: aspect === 255 ? null : aspect * 2,
      lisiere: (this.flags[i] & FLAG_LISIERE) !== 0,
      latitude: this.center(i).lat,
    };
  }

  forestLabel(i: number): string {
    if (this.forest[i] === 0) return 'Hors forêt (prairies, haies, vergers…)';
    return this.meta.classes[this.forest[i]]?.label ?? 'Forêt';
  }
}

const R = 6378137;
export function lonLatTo3857(lon: number, lat: number): [number, number] {
  const x = (lon * Math.PI * R) / 180;
  const y = R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return [x, y];
}
export function mercatorToLonLat(x: number, y: number): [number, number] {
  return [(x / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI)];
}

// --- loading ----------------------------------------------------------------------------------
function dataUrl(path: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/';
  return new URL(`data/habitat/${path}`, base).href;
}

/** Files to keep for offline use of a département. */
export function habitatUrls(id: string): string[] {
  return [dataUrl('index.json'), dataUrl(`${id}.json`), dataUrl(`${id}.bin.gz`)];
}

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buf);
  // Already decompressed by the server (Content-Encoding) → no gzip magic number.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return buf;
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

let indexCache: Promise<HabitatIndexEntry[]> | null = null;
export function loadIndex(fetchImpl: typeof fetch = fetch): Promise<HabitatIndexEntry[]> {
  if (!indexCache)
    indexCache = fetchImpl(dataUrl('index.json'))
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => {
        indexCache = null;
        return [];
      });
  return indexCache;
}

/** Départements whose grid box contains the point, closest box centre first. */
export function findDepartements(index: HabitatIndexEntry[], lat: number, lon: number): HabitatIndexEntry[] {
  const dist = (d: HabitatIndexEntry) => {
    const lons = d.corners.map((c) => c[0]);
    const lats = d.corners.map((c) => c[1]);
    const cx = (Math.min(...lons) + Math.max(...lons)) / 2;
    const cy = (Math.min(...lats) + Math.max(...lats)) / 2;
    return ((cx - lon) * Math.cos((lat * Math.PI) / 180)) ** 2 + (cy - lat) ** 2;
  };
  return index
    .filter((d) => {
      const lons = d.corners.map((c) => c[0]);
      const lats = d.corners.map((c) => c[1]);
      return lon >= Math.min(...lons) && lon <= Math.max(...lons) && lat >= Math.min(...lats) && lat <= Math.max(...lats);
    })
    .sort((a, b) => dist(a) - dist(b));
}

/** The département whose grid contains the point (closest box centre). */
export function findDepartement(index: HabitatIndexEntry[], lat: number, lon: number): HabitatIndexEntry | undefined {
  return findDepartements(index, lat, lon)[0];
}

/** Loads the grid that really covers the point (cell inside the département), trying neighbours. */
export async function loadGridFor(index: HabitatIndexEntry[], lat: number, lon: number, fetchImpl: typeof fetch = fetch): Promise<HabitatGrid | null> {
  const candidates = findDepartements(index, lat, lon);
  let fallback: HabitatGrid | null = null;
  for (const d of candidates) {
    const g = await loadGrid(d.id, fetchImpl).catch(() => null);
    if (!g) continue;
    const i = g.indexOf(lat, lon);
    if (i >= 0 && g.flags[i] & FLAG_IN_DEP) return g;
    fallback ??= g;
  }
  return fallback;
}

const gridCache = new Map<string, Promise<HabitatGrid>>();
export function loadGrid(id: string, fetchImpl: typeof fetch = fetch): Promise<HabitatGrid> {
  let p = gridCache.get(id);
  if (!p) {
    p = (async () => {
      const [metaRes, binRes] = await Promise.all([fetchImpl(dataUrl(`${id}.json`)), fetchImpl(dataUrl(`${id}.bin.gz`))]);
      if (!metaRes.ok || !binRes.ok) throw new Error(`Données d'habitat ${id} indisponibles`);
      const meta = (await metaRes.json()) as HabitatMeta;
      return new HabitatGrid(meta, await gunzip(await binRes.arrayBuffer()));
    })();
    p.catch(() => gridCache.delete(id));
    gridCache.set(id, p);
  }
  return p;
}
