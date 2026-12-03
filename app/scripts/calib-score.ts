/**
 * Calibration, step 2: computes the app's own score factors (habitat, season, weather) for every
 * observation fetched by pipeline/champi_pipeline/calibrate_fetch.py, with the real habitat grids.
 *
 * Usage (from app/): node --no-warnings --import ./scripts/ts-register.mjs scripts/calib-score.ts <obs.jsonl> <habitat dir> <out.jsonl>
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { habitatFactor } from '../src/engine/habitat.ts';
import { seasonFactor } from '../src/engine/season.ts';
import type { DailyWeather, HabitatCell, Species } from '../src/engine/types.ts';
import { computeIndicators, weatherFactor } from '../src/engine/weather.ts';
import { FLAG_IN_DEP, HabitatGrid, findDepartements, type HabitatIndexEntry } from '../src/services/habitat.ts';

const [obsPath, habDir, outPath] = process.argv.slice(2);
const species: Species[] = JSON.parse(readFileSync(new URL('../src/data/species.json', import.meta.url), 'utf8')).especes;
const index: HabitatIndexEntry[] = existsSync(`${habDir}/index.json`) ? JSON.parse(readFileSync(`${habDir}/index.json`, 'utf8')) : [];

const grids = new Map<string, HabitatGrid | null>();
function grid(id: string): HabitatGrid | null {
  if (!grids.has(id)) {
    try {
      const meta = JSON.parse(readFileSync(`${habDir}/${id}.json`, 'utf8'));
      const raw = gunzipSync(readFileSync(`${habDir}/${id}.bin.gz`));
      grids.set(id, new HabitatGrid(meta, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
    } catch {
      grids.set(id, null);
    }
  }
  return grids.get(id)!;
}

function habitatAt(lat: number, lon: number): { cell: HabitatCell; known: boolean; forest: boolean; forestClass: string | null } {
  for (const d of findDepartements(index, lat, lon)) {
    const g = grid(d.id);
    if (!g) continue;
    const i = g.indexOf(lat, lon);
    if (i < 0 || !(g.flags[i] & FLAG_IN_DEP)) continue;
    return { cell: g.cell(i), known: true, forest: g.isForest(i), forestClass: g.forestLabel(i) };
  }
  return { cell: { arbres: {}, roche: null, ph: null, altitude: null, pente: null, exposition: null, lisiere: false, latitude: lat }, known: false, forest: false, forestClass: null };
}

const lines = readFileSync(obsPath, 'utf8').split('\n').filter(Boolean);
const out: string[] = [];
for (const line of lines) {
  const o = JSON.parse(line) as { lat: number; lon: number; date: string; kind: string; species: string | null; weather: DailyWeather[]; licence: string };
  const i = o.weather.findIndex((d) => d.date === o.date);
  if (i < 0) continue;
  const hab = habitatAt(o.lat, o.lon);
  const factors: Record<string, [number, number, number]> = {};
  for (const sp of species) {
    const h = hab.known && !hab.forest ? 0 : habitatFactor(sp, hab.cell).value;
    const s = seasonFactor(sp, o.date, hab.cell.altitude, o.lat).value;
    const w = weatherFactor(sp, computeIndicators(o.weather, i, sp.meteo.pluieDeclencheurMm)).value;
    factors[sp.id] = [round(h), round(s), round(w)];
  }
  const ind = computeIndicators(o.weather, i, 15);
  out.push(
    JSON.stringify({
      kind: o.kind,
      species: o.species,
      lat: o.lat,
      lon: o.lon,
      date: o.date,
      licence: o.licence,
      habitatKnown: hab.known,
      forest: hab.forest,
      forestClass: hab.forestClass,
      altitude: hab.cell.altitude,
      roche: hab.cell.roche,
      ind: { rain7: ind.rain7, rain15: ind.rain15, rain30: ind.rain30, daysSinceGoodRain: ind.daysSinceGoodRain, soilTemp: ind.soilTemp, waterBalance15: ind.waterBalance15 },
      factors,
    }),
  );
}
writeFileSync(outPath, out.join('\n') + '\n');
console.log(`${out.length} observations scored, ${[...grids.values()].filter(Boolean).length} grids used`);

function round(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}
