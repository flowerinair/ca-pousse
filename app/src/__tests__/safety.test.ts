/**
 * Non-negotiable rules, checked automatically.
 * - The app never says a mushroom is edible.
 * - Every species lists its dangerous look-alikes.
 * - The safety message is exactly the one required.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SPECIES, speciesFile } from '../data/species';

const SRC = join(import.meta.dirname, '..');
const ROOT_FILES = [join(SRC, '..', 'App.tsx')];

function allSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : allSourceFiles(p);
    return /\.(tsx?|json)$/.test(name) ? [p] : [];
  });
}

describe('règles de sécurité', () => {
  it('le mot « comestible » n’apparaît nulle part dans l’appli', () => {
    for (const file of [...allSourceFiles(SRC), ...ROOT_FILES]) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/comestible|edible|bon à manger/i);
    }
  });

  it('le message de sécurité est exactement celui demandé', () => {
    expect(speciesFile.messageSecurite).toBe(
      'Ne consommez jamais un champignon sans certitude absolue. Faites vérifier votre récolte par un pharmacien ou une association mycologique. En cas de symptômes : 15, 112 ou centre antipoison.',
    );
  });

  it('chaque espèce liste au moins une confusion', () => {
    for (const s of SPECIES) expect(s.confusions.length, s.id).toBeGreaterThan(0);
  });

  it('les confusions mortelles connues sont présentes', () => {
    const conf = (id: string) => SPECIES.find((s) => s.id === id)!.confusions.map((c) => c.scientifique).join(' ');
    expect(conf('morchella_spp')).toMatch(/Gyromitra/);
    expect(conf('cantharellus_cibarius')).toMatch(/Omphalotus/);
    expect(conf('macrolepiota_procera')).toMatch(/Lepiota/);
  });

  it('les fiches sont marquées « à relire par un mycologue »', () => {
    expect((speciesFile as unknown as { statut: string }).statut).toMatch(/MYCOLOGUE/);
  });
});
