import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { IGN_PLAN } from '../services/offlineZone';
import type { MapViewProps } from './MapView.types';


const STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    ign: { type: 'raster', tiles: [IGN_PLAN], tileSize: 256, maxzoom: 18, attribution: '© IGN – Plan IGN' },
  },
  layers: [{ id: 'ign', type: 'raster', source: 'ign' }],
};

// The map worker is served as a static file (copied to public/ by `npm run copy-worker`).
if (typeof document !== 'undefined') maplibregl.setWorkerUrl(new URL('maplibre-gl-worker.mjs', document.baseURI).href);

const FRANCE_CENTER: [number, number] = [2.5, 46.5];
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

function cellPolygon(lat: number, lon: number, half = 0.015): Feature<Polygon> {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [[[lon - half, lat - half], [lon + half, lat - half], [lon + half, lat + half], [lon - half, lat + half], [lon - half, lat - half]]],
    },
  };
}

export default function MapView({ point, onSelect, height = 320, overlay, markers, track, center, showWeatherCell = false, rules }: MapViewProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const ready = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({ container: container.current, style: STYLE, center: FRANCE_CENTER, zoom: 5, attributionControl: { compact: true }, maxZoom: 17 });
    m.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    m.on('click', (e) => onSelectRef.current?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
    ready.current = new Promise((resolve) =>
      m.on('load', () => {
        m.addSource('cell', { type: 'geojson', data: EMPTY });
        m.addLayer({ id: 'cell-line', type: 'line', source: 'cell', paint: { 'line-color': '#1b5e20', 'line-width': 2, 'line-dasharray': [2, 2] } });
        m.addSource('rules', { type: 'geojson', data: EMPTY });
        m.addLayer({
          id: 'rules',
          type: 'line',
          source: 'rules',
          paint: { 'line-color': ['match', ['get', 'kind'], 'protection', '#c62828', '#1565c0'], 'line-width': 2.5, 'line-dasharray': [3, 2] },
        });
        m.addSource('track', { type: 'geojson', data: EMPTY });
        m.addLayer({ id: 'track', type: 'line', source: 'track', paint: { 'line-color': '#6a1b9a', 'line-width': 4 } });
        m.addSource('markers', { type: 'geojson', data: EMPTY });
        m.addLayer({
          id: 'markers',
          type: 'circle',
          source: 'markers',
          paint: { 'circle-radius': 11, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 },
        });
        resolve();
      }),
    );
    map.current = m;
    return () => m.remove();
  }, []);

  // Score overlay (an image stretched on the habitat grid corners).
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    ready.current?.then(() => {
      const src = m.getSource('score') as maplibregl.ImageSource | undefined;
      if (!overlay) {
        if (m.getLayer('score')) m.removeLayer('score');
        if (src) m.removeSource('score');
        return;
      }
      const coords = overlay.corners as [[number, number], [number, number], [number, number], [number, number]];
      if (src) src.updateImage({ url: overlay.url, coordinates: coords });
      else {
        m.addSource('score', { type: 'image', url: overlay.url, coordinates: coords });
        m.addLayer({ id: 'score', type: 'raster', source: 'score', paint: { 'raster-opacity': 0.72, 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }, 'cell-line');
      }
    });
  }, [overlay]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    ready.current?.then(() => (m.getSource('rules') as maplibregl.GeoJSONSource).setData(rules ?? EMPTY));
  }, [rules]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    ready.current?.then(() => {
      const fc: FeatureCollection<Point> = {
        type: 'FeatureCollection',
        features: (markers ?? []).map((mk) => ({ type: 'Feature', properties: { label: mk.label, color: mk.color ?? '#1565c0' }, geometry: { type: 'Point', coordinates: [mk.lon, mk.lat] } })),
      };
      (m.getSource('markers') as maplibregl.GeoJSONSource).setData(fc);
    });
  }, [markers]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    ready.current?.then(() => {
      const line: Feature<LineString> = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: (track ?? []).map((p) => [p.lon, p.lat]) } };
      (m.getSource('track') as maplibregl.GeoJSONSource).setData(track && track.length > 1 ? line : EMPTY);
    });
  }, [track]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (point) {
      if (!marker.current) marker.current = new maplibregl.Marker({ color: '#c62828' });
      marker.current.setLngLat([point.lon, point.lat]).addTo(m);
    } else marker.current?.remove();
    ready.current?.then(() => (m.getSource('cell') as maplibregl.GeoJSONSource).setData(point && showWeatherCell ? cellPolygon(point.lat, point.lon) : EMPTY));
  }, [point, showWeatherCell]);

  useEffect(() => {
    const m = map.current;
    if (!m || !center) return;
    m.flyTo({ center: [center.lon, center.lat], zoom: Math.max(m.getZoom(), 12) });
  }, [center?.lat, center?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={container} style={{ width: '100%', height, borderRadius: 16, overflow: 'hidden' }} data-testid="map" />;
}
