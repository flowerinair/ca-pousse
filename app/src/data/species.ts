import raw from './species.json';
import type { Species, SpeciesGroup } from '../engine/types';

export interface SpeciesFile {
  version: number;
  groupes: SpeciesGroup[];
  especes: Species[];
  messageSecurite: string;
  messageLegal: string;
  messageEstimation: string;
}

/** Throws a readable error if species.json is inconsistent (checked by the tests too). */
export function validateSpeciesFile(f: SpeciesFile): void {
  const ids = new Set(f.especes.map((s) => s.id));
  for (const g of f.groupes) for (const id of g.especes) if (!ids.has(id)) throw new Error(`Groupe ${g.id} : espèce inconnue ${id}`);
  for (const s of f.especes) {
    const [a, b, c, d] = s.meteo.tempSol;
    if (!(a <= b && b <= c && c <= d)) throw new Error(`${s.id} : tempSol doit être croissant`);
    const [mn, mx] = s.meteo.delaiPousseJours;
    if (!(mn > 0 && mn <= mx)) throw new Error(`${s.id} : delaiPousseJours invalide`);
    const { min, optMin, optMax, max } = s.altitude;
    if (!(min <= optMin && optMin <= optMax && optMax <= max)) throw new Error(`${s.id} : altitudes incohérentes`);
    if (s.confusions.length === 0) throw new Error(`${s.id} : au moins une confusion doit être listée`);
    for (const v of Object.values(s.arbres)) if (v < 0 || v > 1) throw new Error(`${s.id} : poids d'arbre hors 0–1`);
  }
}

import calibration from './calibration.json';
import { setCalibration } from '../engine/calibration';

setCalibration(calibration.adopted ? calibration.exponents : null);

export const speciesFile = raw as unknown as SpeciesFile;
validateSpeciesFile(speciesFile);

export const SPECIES = speciesFile.especes;
export const GROUPS = speciesFile.groupes;
export const groupById = (id: string) => GROUPS.find((g) => g.id === id);
