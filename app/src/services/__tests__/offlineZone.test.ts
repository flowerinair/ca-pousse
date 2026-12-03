import { describe, expect, it } from 'vitest';
import { estimateMb, lonLatToTile, tilesAround, tileUrl } from '../offlineZone';

describe('télécharger cette zone', () => {
  it('converts coordinates to slippy tiles', () => {
    expect(lonLatToTile(0, 0, 1)).toEqual({ x: 1, y: 1 });
    // Paris, zoom 12
    expect(lonLatToTile(2.3522, 48.8566, 12)).toEqual({ x: 2074, y: 1409 });
  });
  it('lists a reasonable number of tiles for 5 km', () => {
    const t = tilesAround(45.27, 1.77, 5);
    expect(t.length).toBeGreaterThan(100);
    expect(t.length).toBeLessThan(400);
    expect(new Set(t.map((x) => x.z))).toEqual(new Set([12, 13, 14, 15]));
    expect(estimateMb(t.length)).toBeGreaterThan(1);
  });
  it('builds IGN WMTS urls', () => {
    expect(tileUrl(14, 8273, 5900)).toContain('TILEMATRIX=14&TILEROW=5900&TILECOL=8273');
  });
});
