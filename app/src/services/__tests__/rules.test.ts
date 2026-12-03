import { describe, expect, it } from 'vitest';
import { loadRules, normalize, rulesAt, wfsUrl } from '../rules';

const square = (lon: number, lat: number, d: number) => ({ type: 'Polygon' as const, coordinates: [[[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]] });
const onf = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: { llib_frt: 'Forêt sectionale de Poissac', cdom_frt: 'NON' }, geometry: square(1.8, 45.3, 0.01) }] };
const prot = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: { toponyme: 'Narse', nature: 'Réserve naturelle', nature_detaillee: 'Réserve naturelle nationale' }, geometry: square(1.9, 45.3, 0.01) }] };

describe("règles d'accès", () => {
  it('builds a WFS 2.0 bbox query', () => {
    const u = new URL(wfsUrl('BDTOPO_V3:parc_ou_reserve', 45.3, 1.8, 5));
    expect(u.searchParams.get('TYPENAMES')).toBe('BDTOPO_V3:parc_ou_reserve');
    expect(u.searchParams.get('BBOX')).toMatch(/^45\.25\d*,1\.73\d*,45\.34\d*,1\.86\d*,urn/);
  });
  it('explains public forests, protected areas and private land', () => {
    const fc = normalize(onf, prot);
    expect(rulesAt(fc, 45.3, 1.8)[0]).toMatch(/Poissac.*communale ou sectionale.*tolérée/);
    const r = rulesAt(fc, 45.3, 1.9);
    expect(r[0]).toMatch(/Narse.*souvent interdite/);
    expect(r[1]).toMatch(/probablement privé/);
    expect(rulesAt(fc, 46, 3)).toHaveLength(1);
  });
  it('fixes swapped axes from the server', async () => {
    const swapped = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { llib_frt: 'F' }, geometry: { type: 'Polygon', coordinates: square(1.8, 45.3, 0.01).coordinates.map((r) => r.map(([x, y]) => [y, x])) } }] };
    const fake = (async (u: string) => ({ ok: true, json: async () => (u.includes('ONF') ? structuredClone(swapped) : { type: 'FeatureCollection', features: [] }) })) as unknown as typeof fetch;
    const fc = await loadRules(45.3, 1.8, 6, fake);
    expect(rulesAt(fc, 45.3, 1.8)[0]).toMatch(/^F —/);
  });
});
