import type { LatLon } from '../services/openMeteo';

export interface MapViewProps {
  point: LatLon | null;
  onSelect?: (p: LatLon) => void;
  height?: number;
}
