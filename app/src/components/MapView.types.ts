import type { LatLon } from '../services/openMeteo';

export interface MapOverlay {
  /** data URL of the score image */
  url: string;
  /** TL, TR, BR, BL (lon, lat) */
  corners: [number, number][];
}

export interface MapMarker extends LatLon {
  label: string;
  color?: string;
}

import type { FeatureCollection } from 'geojson';

export interface MapViewProps {
  /** outlines of public forests / protected areas (property kind) */
  rules?: FeatureCollection | null;
  point: LatLon | null;
  onSelect?: (p: LatLon) => void;
  height?: number;
  overlay?: MapOverlay | null;
  markers?: MapMarker[];
  /** polyline of the GPS track */
  track?: LatLon[];
  /** fly to this position when it changes */
  center?: LatLon | null;
  /** draw the ~3 km weather square around `point` */
  showWeatherCell?: boolean;
}
