/**
 * Shared app state: favourite species, current position, habitat grid and weather of the area.
 * Everything is computed on the phone; nothing personal leaves it.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DailyWeather } from '../engine/types';
import { getPosition, loadPref, savePref, type Position } from '../services/device';
import { FLAG_IN_DEP, findDepartement, loadGridFor, loadIndex, type HabitatGrid, type HabitatIndexEntry } from '../services/habitat';
import { fetchWeather, parisToday, snapToWeatherCell, type LatLon } from '../services/openMeteo';
import { loadAreaWeather, type AreaWeather } from '../services/weatherGrid';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface AppState {
  today: string;
  favorites: string[];
  setFavorites(ids: string[]): void;
  onboarded: boolean;
  finishOnboarding(): void;
  groupId: string;
  setGroupId(id: string): void;
  position: Position | null;
  locate(): Promise<void>;
  /** point used for weather: the chosen point on the map, else the phone's position */
  focus: LatLon | null;
  setFocus(p: LatLon | null): void;
  pointWeather: DailyWeather[] | null;
  index: HabitatIndexEntry[];
  grid: HabitatGrid | null;
  gridStatus: Status;
  areaWeather: AreaWeather | null;
  weatherStatus: Status;
  error: string | null;
  online: boolean;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const today = parisToday();
  const [favorites, setFavoritesState] = useState<string[]>(() => loadPref('favorites', ['cepes', 'girolle']));
  const [onboarded, setOnboarded] = useState<boolean>(() => loadPref('onboarded', false));
  const [groupId, setGroupId] = useState<string>(() => loadPref<string[]>('favorites', ['cepes'])[0] ?? 'cepes');
  const [position, setPosition] = useState<Position | null>(() => loadPref<Position | null>('lastPosition', null));
  const [focus, setFocus] = useState<LatLon | null>(null);
  const [pointWeather, setPointWeather] = useState<DailyWeather[] | null>(null);
  const [index, setIndex] = useState<HabitatIndexEntry[]>([]);
  const [grid, setGrid] = useState<HabitatGrid | null>(null);
  const [gridStatus, setGridStatus] = useState<Status>('idle');
  const [areaWeather, setAreaWeather] = useState<AreaWeather | null>(null);
  const [weatherStatus, setWeatherStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine !== false);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener?.('online', on);
    window.addEventListener?.('offline', off);
    return () => {
      window.removeEventListener?.('online', on);
      window.removeEventListener?.('offline', off);
    };
  }, []);

  const setFavorites = useCallback((ids: string[]) => {
    setFavoritesState(ids);
    savePref('favorites', ids);
  }, []);
  const finishOnboarding = useCallback(() => {
    setOnboarded(true);
    savePref('onboarded', true);
  }, []);

  const locate = useCallback(async () => {
    setError(null);
    try {
      const p = await getPosition();
      setPosition(p);
      setFocus(null);
      savePref('lastPosition', p);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const target: LatLon | null = focus ?? (position ? { lat: position.lat, lon: position.lon } : null);
  const targetKey = target ? `${target.lat.toFixed(3)},${target.lon.toFixed(3)}` : '';

  // Weather at the focus point (≈3 km cell): 30 past days + 8 forecast days.
  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    fetchWeather([snapToWeatherCell(target)])
      .then(([w]) => !cancelled && setPointWeather(w))
      .catch((e) => !cancelled && setError(`Météo indisponible : ${e instanceof Error ? e.message : e}`));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  useEffect(() => {
    loadIndex().then(setIndex);
  }, []);

  // Habitat grid of the département containing the focus point (a neighbour's box may overlap).
  const dep = target && index.length ? findDepartement(index, target.lat, target.lon) : undefined;
  const inCurrentGrid = (() => {
    if (!grid || !target) return false;
    const i = grid.indexOf(target.lat, target.lon);
    return i >= 0 && (grid.flags[i] & FLAG_IN_DEP) !== 0;
  })();
  const gridKey = dep && !inCurrentGrid ? `${dep.id}:${targetKey}` : null;
  useEffect(() => {
    if (!gridKey || !target) return;
    let cancelled = false;
    setGridStatus('loading');
    loadGridFor(index, target.lat, target.lon)
      .then((g) => {
        if (cancelled) return;
        if (g && g !== grid) setGrid(g);
        setGridStatus(g ? 'ready' : 'error');
      })
      .catch((e) => {
        if (cancelled) return;
        setGridStatus('error');
        setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridKey]);

  // Weather for the whole grid area.
  useEffect(() => {
    if (!grid) return;
    let cancelled = false;
    setWeatherStatus('loading');
    loadAreaWeather(grid)
      .then((aw) => {
        if (cancelled) return;
        setAreaWeather(aw);
        setWeatherStatus('ready');
      })
      .catch((e) => {
        if (cancelled) return;
        setWeatherStatus('error');
        setError(`Météo de la zone indisponible : ${e instanceof Error ? e.message : e}`);
      });
    return () => {
      cancelled = true;
    };
  }, [grid]);

  const value = useMemo<AppState>(
    () => ({
      today,
      favorites,
      setFavorites,
      onboarded,
      finishOnboarding,
      groupId,
      setGroupId,
      position,
      locate,
      focus,
      setFocus,
      pointWeather,
      index,
      grid,
      gridStatus,
      areaWeather,
      weatherStatus,
      error,
      online,
    }),
    [today, favorites, setFavorites, onboarded, finishOnboarding, groupId, position, locate, focus, pointWeather, index, grid, gridStatus, areaWeather, weatherStatus, error, online],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}
