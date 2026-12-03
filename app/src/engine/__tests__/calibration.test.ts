import { afterEach, describe, expect, it } from 'vitest';
import { combine, getCalibration, setCalibration } from '../calibration';

describe('calibration exponents', () => {
  afterEach(() => setCalibration(null));
  it('defaults to the plain product', () => {
    expect(combine(0.5, 0.5, 0.5)).toBe(0.125);
  });
  it('applies exponents and rejects absurd values', () => {
    setCalibration({ habitat: 2, saison: 1, meteo: 0.5 });
    expect(combine(0.5, 1, 0.25)).toBeCloseTo(0.125);
    setCalibration({ habitat: -1, saison: 99, meteo: 1 });
    expect(getCalibration()).toEqual({ habitat: 1, saison: 1, meteo: 1 });
  });
});
