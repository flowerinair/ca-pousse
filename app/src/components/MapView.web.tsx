import type { Feature, Polygon } from 'geojson';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { MapViewProps } from './MapView.types';

/** IGN « Plan IGN v2 » topographic tiles from the Géoplateforme (Licence Ouverte 2.0, no key). */
const IGN_PLAN =
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/png';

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

/** Square outline of the ~3 km weather cell around the selected point. */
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

export default function MapView({ point, onSelect, height = 320 }: MapViewProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({ container: container.current, style: STYLE, center: FRANCE_CENTER, zoom: 5, attributionControl: { compact: true } });
    m.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    m.on('click', (e) => onSelectRef.current?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
    m.on('load', () => {
      m.addSource('cell', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'cell-fill', type: 'fill', source: 'cell', paint: { 'fill-color': '#2e7d32', 'fill-opacity': 0.12 } });
      m.addLayer({ id: 'cell-line', type: 'line', source: 'cell', paint: { 'line-color': '#1b5e20', 'line-width': 2 } });
    });
    map.current = m;
    return () => m.remove();
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !point) return;
    if (!marker.current) marker.current = new maplibregl.Marker({ color: '#c62828' });
    marker.current.setLngLat([point.lon, point.lat]).addTo(m);
    const update = () => (m.getSource('cell') as maplibregl.GeoJSONSource | undefined)?.setData(cellPolygon(point.lat, point.lon));
    if (m.isStyleLoaded()) update();
    else m.once('load', update);
    if (m.getZoom() < 11) m.flyTo({ center: [point.lon, point.lat], zoom: 12 });
  }, [point]);

  return <div ref={container} style={{ width: '100%', height, borderRadius: 16, overflow: 'hidden' }} data-testid="map" />;
}
