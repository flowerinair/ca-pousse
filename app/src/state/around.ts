/** « Autour de moi » : index for the forests within a few km of a point, for each day of the week. */
import { NO_SCORE, scoreGrid } from '../engine/gridScore';
import { scoreGroup, scoreWeek } from '../engine/score';
import type { DailyWeather, HabitatCell, ScoreResult, SpeciesGroup } from '../engine/types';
import { addDays } from '../engine/util';
import { SPECIES } from '../data/species';
import type { HabitatGrid } from '../services/habitat';
import { weatherIndexFn, type AreaWeather } from '../services/weatherGrid';

export interface AroundDay extends ScoreResult {
  /** where the best forest is (for "voir sur la carte") */
  best?: { lat: number; lon: number };
  /** true when no forest map is available and the score ignores the habitat */
  habitatUnknown: boolean;
}

function unknownHabitat(lat: number): HabitatCell {
  return { arbres: {}, roche: null, ph: null, altitude: null, pente: null, exposition: null, lisiere: false, latitude: lat };
}

/**
 * With a forest map: the index is the score reached by the best 10 % of forest cells within
 * `radiusKm` (robust to one odd cell), and the reasons are those of the best cell.
 * Without a forest map: season × weather only, habitat neutral.
 */
export function aroundWeek(opts: {
  group: SpeciesGroup;
  today: string;
  center: { lat: number; lon: number };
  pointWeather: DailyWeather[] | null;
  grid: HabitatGrid | null;
  areaWeather: AreaWeather | null;
  radiusKm?: number;
}): AroundDay[] {
  const { group, today, center, pointWeather, grid, areaWeather, radiusKm = 5 } = opts;
  const species = SPECIES.filter((s) => group.especes.includes(s.id));

  if (!grid || !areaWeather || grid.indexOf(center.lat, center.lon) < 0) {
    if (!pointWeather) return [];
    return scoreWeek(group, SPECIES, { habitat: unknownHabitat(center.lat), weather: pointWeather, today }).map((r) => ({ ...r, habitatUnknown: true }));
  }

  const i0 = grid.indexOf(center.lat, center.lon);
  const row0 = Math.floor(i0 / grid.width);
  const col0 = i0 % grid.width;
  const span = Math.ceil((radiusKm * 1000) / grid.meta.cellGround);
  const window = { r0: row0 - span, r1: row0 + span, c0: col0 - span, c1: col0 + span };
  const wIndex = weatherIndexFn(areaWeather);

  const out: AroundDay[] = [];
  for (let k = 0; k <= 7; k++) {
    const date = addDays(today, k);
    const scores = scoreGrid({ grid, species, date, weather: areaWeather.series, weatherIndex: wIndex, window });
    const vals: { v: number; i: number }[] = [];
    for (let r = Math.max(0, window.r0); r <= Math.min(grid.height - 1, window.r1); r++)
      for (let c = Math.max(0, window.c0); c <= Math.min(grid.width - 1, window.c1); c++) {
        const i = r * grid.width + c;
        if (scores[i] === NO_SCORE) continue;
        const dr = r - row0;
        const dc = c - col0;
        if (dr * dr + dc * dc > span * span) continue;
        vals.push({ v: scores[i], i });
      }
    if (vals.length === 0) {
      out.push({ ...scoreGroup(group, SPECIES, { habitat: unknownHabitat(center.lat), weather: areaWeather.series[wIndex(row0, col0)], date, today }), score: 0, habitatUnknown: false, reasons: [{ kind: 'moins', text: `Pas de forêt à moins de ${radiusKm} km`, weight: 10 }] });
      continue;
    }
    vals.sort((a, b) => b.v - a.v);
    const p90 = vals[Math.floor(vals.length * 0.1)];
    const bestCell = vals[0].i;
    const series = areaWeather.series[wIndex(Math.floor(bestCell / grid.width), bestCell % grid.width)];
    const detail = scoreGroup(group, SPECIES, { habitat: grid.cell(bestCell), weather: series, date, today });
    out.push({ ...detail, score: p90.v, best: grid.center(bestCell), habitatUnknown: false });
  }
  return out;
}

/** Full explanation for one tapped cell. */
export function explainCell(grid: HabitatGrid, aw: AreaWeather, group: SpeciesGroup, cellIndex: number, date: string, today: string): ScoreResult & { forestLabel: string } {
  const series = aw.series[weatherIndexFn(aw)(Math.floor(cellIndex / grid.width), cellIndex % grid.width)];
  const r = scoreGroup(group, SPECIES, { habitat: grid.cell(cellIndex), weather: series, date, today });
  return { ...r, forestLabel: grid.forestLabel(cellIndex) };
}
