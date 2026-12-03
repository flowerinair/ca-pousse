/**
 * « Règles d'accès » : public forests (ONF) and protected areas (parcs, réserves, arrêtés de
 * protection) around a point, from the IGN Géoplateforme WFS (no key, Licence Ouverte).
 * Shown as outlines on the map and as plain-language reminders when a place is tapped.
 */
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';

const WFS = 'https://data.geopf.fr/wfs/ows';
export type RuleKind = 'foret_publique' | 'protection';

export interface RuleProps {
  kind: RuleKind;
  name: string;
  detail: string;
}
export type RuleFeature = Feature<Polygon | MultiPolygon, RuleProps>;

export function wfsUrl(typeName: string, lat: number, lon: number, radiusKm: number): string {
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  const p = new URLSearchParams({
    SERVICE: 'WFS',
    VERSION: '2.0.0',
    REQUEST: 'GetFeature',
    TYPENAMES: typeName,
    OUTPUTFORMAT: 'application/json',
    SRSNAME: 'EPSG:4326',
    COUNT: '300',
    BBOX: `${(lat - dLat).toFixed(4)},${(lon - dLon).toFixed(4)},${(lat + dLat).toFixed(4)},${(lon + dLon).toFixed(4)},urn:ogc:def:crs:EPSG::4326`,
  });
  return `${WFS}?${p.toString()}`;
}

/** WFS 2.0 in EPSG:4326 may return (lat, lon): put coordinates back to (lon, lat) when needed. */
function fixAxis(fc: FeatureCollection, lat: number, lon: number): void {
  const g = fc.features[0]?.geometry as Polygon | MultiPolygon | undefined;
  const first = g ? (g.type === 'Polygon' ? g.coordinates[0]?.[0] : g.coordinates[0]?.[0]?.[0]) : undefined;
  if (!first) return;
  const swapped = Math.abs(first[0] - lat) < Math.abs(first[0] - lon) && Math.abs(first[1] - lon) < Math.abs(first[1] - lat);
  if (!swapped) return;
  const sw = (c: unknown): unknown => (typeof (c as number[])[0] === 'number' ? [(c as number[])[1], (c as number[])[0]] : (c as unknown[]).map(sw));
  for (const f of fc.features) (f.geometry as Polygon).coordinates = sw((f.geometry as Polygon).coordinates) as Position[][];
}

export function normalize(onf: FeatureCollection | null, prot: FeatureCollection | null): FeatureCollection<Polygon | MultiPolygon, RuleProps> {
  const out: RuleFeature[] = [];
  for (const f of onf?.features ?? []) {
    if (!f.geometry || !/Polygon/.test(f.geometry.type)) continue;
    const p = (f.properties ?? {}) as Record<string, string>;
    const domaniale = p.cdom_frt === 'OUI';
    out.push({ type: 'Feature', geometry: f.geometry as Polygon, properties: { kind: 'foret_publique', name: p.llib_frt || 'Forêt publique', detail: domaniale ? 'Forêt domaniale (État), gérée par l’ONF' : 'Forêt communale ou sectionale, gérée par l’ONF' } });
  }
  for (const f of prot?.features ?? []) {
    if (!f.geometry || !/Polygon/.test(f.geometry.type)) continue;
    const p = (f.properties ?? {}) as Record<string, string>;
    out.push({ type: 'Feature', geometry: f.geometry as Polygon, properties: { kind: 'protection', name: p.toponyme || p.nature || 'Espace protégé', detail: p.nature_detaillee || p.nature || 'Espace protégé' } });
  }
  return { type: 'FeatureCollection', features: out };
}

function inRing(pt: [number, number], ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function containsPoint(f: RuleFeature, lat: number, lon: number): boolean {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return polys.some((rings) => inRing([lon, lat], rings[0]) && !rings.slice(1).some((h) => inRing([lon, lat], h)));
}

/** Plain-language reminders for a place (always ends with the general rule). */
export function rulesAt(fc: FeatureCollection<Polygon | MultiPolygon, RuleProps> | null, lat: number, lon: number): string[] {
  const hits = (fc?.features ?? []).filter((f) => containsPoint(f, lat, lon));
  const out: string[] = [];
  for (const f of hits) {
    const { kind, name, detail } = f.properties;
    if (kind === 'foret_publique')
      out.push(`${name} — ${detail}. Cueillette en général tolérée pour la consommation familiale (petites quantités) ; un arrêté peut la limiter ou l'interdire : vérifiez l'affichage et la mairie.`);
    else if (/parc national|réserve naturelle|cœur/i.test(detail))
      out.push(`${name} — ${detail}. La cueillette y est souvent interdite ou très encadrée : consultez le règlement de l'espace avant de ramasser quoi que ce soit.`);
    else out.push(`${name} — ${detail}. Des règles particulières peuvent s'appliquer (cueillette, accès, chiens) : renseignez-vous avant d'y aller.`);
  }
  if (!hits.some((f) => f.properties.kind === 'foret_publique'))
    out.push('Hors forêt publique connue : le terrain est probablement privé. Les champignons appartiennent au propriétaire, il faut son accord.');
  return out;
}

const cache = new Map<string, Promise<FeatureCollection<Polygon | MultiPolygon, RuleProps>>>();

/** Public forests and protected areas within ~radiusKm (cached per 0.05° square). */
export function loadRules(lat: number, lon: number, radiusKm = 6, fetchImpl: typeof fetch = fetch) {
  const la = Math.round(lat * 20) / 20;
  const lo = Math.round(lon * 20) / 20;
  const key = `${la},${lo}`;
  let p = cache.get(key);
  if (!p) {
    const get = (t: string) =>
      fetchImpl(wfsUrl(t, la, lo, radiusKm))
        .then((r) => (r.ok ? (r.json() as Promise<FeatureCollection>) : null))
        .then((fc) => {
          if (fc) fixAxis(fc, la, lo);
          return fc;
        })
        .catch(() => null);
    p = Promise.all([get('ONF.FORETS_PUBLIQUES:ONF_FORETS_PUBLIQUES'), get('BDTOPO_V3:parc_ou_reserve')]).then(([a, b]) => {
      if (!a && !b) cache.delete(key);
      return normalize(a, b);
    });
    cache.set(key, p);
  }
  return p;
}
