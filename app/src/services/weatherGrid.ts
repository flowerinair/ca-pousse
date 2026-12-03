/**
 * Weather for a whole map area: points every 0.1° (~8–11 km) covering the habitat grid,
 * fetched in grouped requests (Open-Meteo accepts many coordinates per call).
 * Each grid row/column is mapped to its nearest weather point.
 */
import type { DailyWeather } from '../engine/types';
import type { HabitatGrid } from './habitat';
import { fetchWeather, type LatLon } from './openMeteo';

export const WEATHER_STEP = 0.1;
const BATCH = 50;

export interface AreaWeather {
  points: LatLon[];
  series: DailyWeather[][];
  lat0: number;
  lon0: number;
  nLat: number;
  nLon: number;
  /** weather point index of each grid column / row (precomputed) */
  colToLon: Int32Array;
  rowToLat: Int32Array;
}

export function weatherPointsFor(corners: [number, number][], step = WEATHER_STEP) {
  const lons = corners.map((c) => c[0]);
  const lats = corners.map((c) => c[1]);
  const lon0 = Math.floor(Math.min(...lons) / step) * step;
  const lat0 = Math.floor(Math.min(...lats) / step) * step;
  const nLon = Math.ceil((Math.max(...lons) - lon0) / step) + 1;
  const nLat = Math.ceil((Math.max(...lats) - lat0) / step) + 1;
  const points: LatLon[] = [];
  for (let a = 0; a < nLat; a++)
    for (let b = 0; b < nLon; b++) points.push({ lat: Math.round((lat0 + a * step) * 1000) / 1000, lon: Math.round((lon0 + b * step) * 1000) / 1000 });
  return { points, lat0, lon0, nLat, nLon };
}

export async function loadAreaWeather(grid: HabitatGrid, fetchImpl: typeof fetch = fetch): Promise<AreaWeather> {
  const { points, lat0, lon0, nLat, nLon } = weatherPointsFor(grid.meta.corners);
  const series: DailyWeather[][] = [];
  for (let k = 0; k < points.length; k += BATCH) series.push(...(await fetchWeather(points.slice(k, k + BATCH), fetchImpl)));

  const colToLon = new Int32Array(grid.width);
  for (let c = 0; c < grid.width; c++) {
    const { lon } = grid.center(c); // row 0
    colToLon[c] = Math.min(nLon - 1, Math.max(0, Math.round((lon - lon0) / WEATHER_STEP)));
  }
  const rowToLat = new Int32Array(grid.height);
  for (let r = 0; r < grid.height; r++) {
    const { lat } = grid.center(r * grid.width);
    rowToLat[r] = Math.min(nLat - 1, Math.max(0, Math.round((lat - lat0) / WEATHER_STEP)));
  }
  return { points, series, lat0, lon0, nLat, nLon, colToLon, rowToLat };
}

export function weatherIndexFn(aw: AreaWeather) {
  return (row: number, col: number) => aw.rowToLat[row] * aw.nLon + aw.colToLon[col];
}
