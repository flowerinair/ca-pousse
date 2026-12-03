/** Types shared by the score engine. Pure TypeScript, no React / Expo imports. */

export interface SpeciesSeason {
  /** Day of year (1 = Jan 1). `fin` may be smaller than `debut` when the season crosses New Year. */
  debut: number;
  picDebut: number;
  picFin: number;
  fin: number;
  /** Days of shift per 100 m above 200 m (positive = later in spring / earlier in autumn handled by sign). */
  decalageAltitude: number;
}

export interface SpeciesWeatherParams {
  pluieDeclencheurMm: number;
  delaiPousseJours: [number, number];
  pluie30jIdealMm: number;
  /** [min, optLow, optHigh, max] in °C */
  tempSol: [number, number, number, number];
  ventMaxKmh: number;
}

export interface Species {
  id: string;
  nom: string;
  scientifique: string;
  groupe: string;
  saison: SpeciesSeason;
  altitude: { min: number; optMin: number; optMax: number; max: number };
  arbres: Record<string, number>;
  sol: { calcaire: number; siliceux: number; phMin: number; phMax: number };
  meteo: SpeciesWeatherParams;
  conditionsFavorables: string;
  confusions: { nom: string; scientifique: string; danger: string; indice: string }[];
  avertissementSpecifique?: string;
}

export interface SpeciesGroup {
  id: string;
  nom: string;
  /** used in sentences, e.g. « les cèpes » */
  phrase: string;
  especes: string[];
}

/** One day of weather for one weather cell (~3 km). Missing values are `null`. */
export interface DailyWeather {
  date: string; // YYYY-MM-DD
  precipMm: number | null;
  tMeanC: number | null;
  tMinC: number | null;
  soilTempC: number | null;
  soilMoisture: number | null; // m³/m³
  et0Mm: number | null;
  windMaxKmh: number | null;
  /** true when the value comes from a forecast rather than an observation/analysis */
  forecast: boolean;
}

/** Static habitat description of one map cell (from the Python pipeline). */
export interface HabitatCell {
  /** share (0–1) of each tree code in the cell; empty = unknown */
  arbres: Record<string, number>;
  /** 'calcaire' | 'siliceux' | 'mixte' | null when unknown */
  roche: 'calcaire' | 'siliceux' | 'mixte' | null;
  ph: number | null;
  altitude: number | null;
  /** slope in degrees */
  pente: number | null;
  /** aspect in degrees (0 = north, 90 = east) */
  exposition: number | null;
  lisiere: boolean;
  latitude: number;
}

export type ReasonKind = 'plus' | 'moins' | 'info';

export interface Reason {
  kind: ReasonKind;
  text: string;
  /** importance used to pick the top reasons (higher = shown first) */
  weight: number;
}

export interface FactorResult {
  value: number; // 0–1
  reasons: Reason[];
}

export type Confidence = 'faible' | 'moyenne' | 'bonne';

export interface ScoreResult {
  speciesId: string;
  date: string;
  score: number; // 0–100
  habitat: FactorResult;
  saison: FactorResult;
  meteo: FactorResult;
  confidence: Confidence;
  reasons: Reason[]; // top 3–5
}
