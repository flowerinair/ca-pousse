/**
 * Combination of the three factors: score = 100 × habitat^a × saison^b × météo^c.
 * a = b = c = 1 until a calibration (MODEL_REPORT.md) is adopted; the exponents come from
 * src/data/calibration.json, written by the calibration pipeline.
 */
export interface Exponents {
  habitat: number;
  saison: number;
  meteo: number;
}

let EXP: Exponents = { habitat: 1, saison: 1, meteo: 1 };

export function setCalibration(e: Partial<Exponents> | null | undefined): void {
  const ok = (x: unknown) => typeof x === 'number' && x > 0 && x <= 3;
  EXP = { habitat: ok(e?.habitat) ? e!.habitat! : 1, saison: ok(e?.saison) ? e!.saison! : 1, meteo: ok(e?.meteo) ? e!.meteo! : 1 };
}

export function getCalibration(): Exponents {
  return EXP;
}

export function combine(h: number, s: number, w: number): number {
  if (EXP.habitat === 1 && EXP.saison === 1 && EXP.meteo === 1) return h * s * w;
  return h ** EXP.habitat * s ** EXP.saison * w ** EXP.meteo;
}
