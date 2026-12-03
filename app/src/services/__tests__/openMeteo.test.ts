import { describe, expect, it, vi } from 'vitest';
import { buildUrl, fetchWeather, parisToday, parseResponse, snapToWeatherCell } from '../openMeteo';

const sample = {
  daily: {
    time: ['2026-11-30', '2026-12-01', '2026-12-02'],
    precipitation_sum: [12.5, 0, null],
    temperature_2m_mean: [8, 6.5, 5],
    temperature_2m_min: [3, -2, 1],
    et0_fao_evapotranspiration: [0.6, 0.4, 0.5],
    wind_speed_10m_max: [20, 35, 12],
  },
  hourly: {
    time: ['2026-11-30T00:00', '2026-11-30T12:00', '2026-12-01T00:00'],
    soil_temperature_6cm: [6, 8, 5],
    soil_moisture_3_to_9cm: [0.3, 0.32, null],
  },
};

describe('Open-Meteo', () => {
  it('asks for 30 past days and 8 forecast days for every cell, in one request', () => {
    const url = buildUrl([
      { lat: 45.9, lon: 6.1 },
      { lat: 45.93, lon: 6.13 },
    ]);
    expect(url).toContain('past_days=30');
    expect(url).toContain('forecast_days=8');
    expect(decodeURIComponent(url)).toContain('latitude=45.900,45.930');
    expect(url).not.toMatch(/apikey/);
  });

  it('snaps to a ~3 km grid', () => {
    expect(snapToWeatherCell({ lat: 45.912, lon: 6.118 })).toEqual({ lat: 45.9, lon: 6.12 });
  });

  it('parses daily values, averages hourly soil values, flags forecasts', () => {
    const [days] = parseResponse(sample, '2026-12-01');
    expect(days).toHaveLength(3);
    expect(days[0]).toMatchObject({ precipMm: 12.5, soilTempC: 7, soilMoisture: 0.31, forecast: false });
    expect(days[1]).toMatchObject({ tMinC: -2, soilTempC: 5, soilMoisture: null, forecast: false });
    expect(days[2]).toMatchObject({ precipMm: null, soilTempC: null, forecast: true });
  });

  it('parses multi-location answers (array)', () => {
    expect(parseResponse([sample, sample], '2026-12-01')).toHaveLength(2);
  });

  it('caches the answer', async () => {
    const fake = vi.fn(async () => new Response(JSON.stringify(sample), { status: 200 }));
    const cells = [{ lat: 44.1, lon: 2.2 }];
    await fetchWeather(cells, fake as unknown as typeof fetch);
    await fetchWeather(cells, fake as unknown as typeof fetch);
    expect(fake).toHaveBeenCalledTimes(1);
  });

  it('gives today in Paris time', () => {
    expect(parisToday(new Date('2026-12-03T23:30:00Z'))).toBe('2026-12-04');
  });
});
