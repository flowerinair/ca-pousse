/** « Mes coins qui apprennent » : turns my journal into outings, coins and statistics. */
import { useEffect, useState } from 'react';
import { haversineKm } from '../engine/gridScore';
import { closestOuting, outingSentence, signatureAt, type PastOuting } from '../engine/similarity';
import { QUANTITY_RANK, type FindLike } from '../engine/stats';
import type { DailyWeather } from '../engine/types';
import { listFinds, type Find } from '../services/journal';

export function outingsFrom(finds: Find[], groupId?: string): PastOuting[] {
  const out: PastOuting[] = [];
  for (const f of finds) {
    if (groupId && f.groupId !== groupId) continue;
    if (!f.weather || f.weather.length < 10) continue;
    const signature = signatureAt(f.weather, f.date);
    if (signature) out.push({ date: f.date, quantityRank: QUANTITY_RANK[f.quantity], signature });
  }
  return out;
}

export function findLikes(finds: Find[]): FindLike[] {
  return finds.map((f) => {
    const s = f.weather ? signatureAt(f.weather, f.date) : null;
    return { date: f.date, groupId: f.groupId, quantity: f.quantity, rain15: s?.rain15 ?? null, rain30: s?.rain30 ?? null, soilTemp: s?.soilTemp ?? null };
  });
}

/** Sentence like « Conditions proches de ta belle sortie du 12 octobre » for a group and a day. */
export function learningSentence(finds: Find[], groupId: string, weather: DailyWeather[] | null, date: string): string | null {
  if (!weather) return null;
  const current = signatureAt(weather, date);
  if (!current) return null;
  // An outing a few days ago is not a "memory" to compare with.
  const t = Date.parse(date);
  const past = outingsFrom(finds, groupId).filter((o) => Math.abs(Date.parse(o.date) - t) > 3 * 86_400_000);
  return outingSentence(closestOuting(current, past));
}

export interface Coin {
  lat: number;
  lon: number;
  finds: Find[];
  groups: string[];
  last: string;
}

/** Groups finds closer than `radiusKm` into « coins » (best spot first). */
export function coinsFrom(finds: Find[], radiusKm = 0.3): Coin[] {
  const coins: Coin[] = [];
  for (const f of [...finds].sort((a, b) => a.date.localeCompare(b.date))) {
    if (f.lat == null || f.lon == null) continue;
    const c = coins.find((c) => haversineKm(c, { lat: f.lat!, lon: f.lon! }) <= radiusKm);
    if (c) {
      c.finds.push(f);
      c.last = f.date;
      if (!c.groups.includes(f.groupId)) c.groups.push(f.groupId);
    } else coins.push({ lat: f.lat, lon: f.lon, finds: [f], groups: [f.groupId], last: f.date });
  }
  const weight = (c: Coin) => c.finds.reduce((s, f) => s + 1 + QUANTITY_RANK[f.quantity], 0);
  return coins.sort((a, b) => weight(b) - weight(a) || b.last.localeCompare(a.last));
}

/** Loads my finds; reloads when `version` changes. */
export function useFinds(version = 0): Find[] {
  const [finds, setFinds] = useState<Find[]>([]);
  useEffect(() => {
    listFinds().then(setFinds).catch(() => setFinds([]));
  }, [version]);
  return finds;
}
