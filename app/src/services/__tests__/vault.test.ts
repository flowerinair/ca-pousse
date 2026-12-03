import { describe, expect, it } from 'vitest';
import { seal, sealedFromLink, shareLink, unseal } from '../vault';

describe('coffre chiffré (sauvegarde et partage)', () => {
  it('round-trips with the right password only', async () => {
    const s = await seal({ finds: [{ id: 'a', lat: 45.1 }] }, 'cèpes-2026', 1000);
    expect(s.startsWith('cp1.1000.')).toBe(true);
    expect(s).not.toContain('45.1');
    expect(await unseal(s, 'cèpes-2026')).toEqual({ finds: [{ id: 'a', lat: 45.1 }] });
    await expect(unseal(s, 'mauvais!')).rejects.toThrow(/Mot de passe incorrect/);
  });
  it('refuses short passwords', async () => {
    await expect(seal({}, '123')).rejects.toThrow(/trop court/);
  });
  it('puts the secret after # in share links', async () => {
    const s = await seal({ lat: 1, lon: 2, groups: ['cepes'] }, 'secret1', 1000);
    const link = shareLink('https://x.test/ca-pousse/#old', s);
    expect(link).toBe(`https://x.test/ca-pousse/#coin=${s}`);
    expect(sealedFromLink(link)).toBe(s);
    expect(sealedFromLink('https://x.test/')).toBeNull();
  });
});
