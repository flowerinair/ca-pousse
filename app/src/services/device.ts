/** Position, compass, small preferences — browser APIs wrapped with safe fallbacks. */

export interface Position {
  lat: number;
  lon: number;
  accuracy: number | null;
  at: number;
}

export function getPosition(timeoutMs = 15000): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return reject(new Error('Localisation indisponible sur cet appareil.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp }),
      (e) => reject(new Error(e.code === 1 ? 'Localisation refusée. Autorisez-la dans Réglages > Safari > Position.' : 'Position introuvable pour le moment.')),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
  });
}

export function watchPosition(onPos: (p: Position) => void, onErr?: (e: Error) => void): () => void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return () => {};
  const id = navigator.geolocation.watchPosition(
    (p) => onPos({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp }),
    (e) => onErr?.(new Error(e.message)),
    { enableHighAccuracy: true, maximumAge: 5_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

type IOSOrientationEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iPhone needs an explicit permission, asked from a button press. */
export async function requestCompassPermission(): Promise<boolean> {
  const E = (typeof DeviceOrientationEvent !== 'undefined' ? DeviceOrientationEvent : undefined) as IOSOrientationEvent | undefined;
  if (!E) return false;
  if (typeof E.requestPermission === 'function') {
    try {
      return (await E.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}

/** Calls back with the heading (degrees from north, clockwise). Returns an unsubscribe function. */
export function watchHeading(onHeading: (deg: number) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
    if (typeof e.webkitCompassHeading === 'number') onHeading(e.webkitCompassHeading);
    else if (e.absolute && e.alpha != null) onHeading((360 - e.alpha) % 360);
  };
  const evt = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  window.addEventListener(evt, handler as EventListener);
  return () => window.removeEventListener(evt, handler as EventListener);
}

// --- small preferences (localStorage, per device) --------------------------------------------
export function loadPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem('cp:' + key);
    return v == null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

export function savePref(key: string, value: unknown): void {
  try {
    localStorage.setItem('cp:' + key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}

/** Coordinates in the two formats rescuers ask for. */
export function formatCoords(lat: number, lon: number): { decimal: string; dms: string } {
  const dms = (v: number, pos: string, neg: string) => {
    const a = Math.abs(v);
    const d = Math.floor(a);
    const m = Math.floor((a - d) * 60);
    const s = ((a - d) * 60 - m) * 60;
    return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″${v >= 0 ? pos : neg}`;
  };
  return { decimal: `${lat.toFixed(5)}, ${lon.toFixed(5)}`, dms: `${dms(lat, 'N', 'S')} ${dms(lon, 'E', 'O')}` };
}

export function routeLinks(lat: number, lon: number) {
  const ll = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${ll}`,
    apple: `https://maps.apple.com/?daddr=${ll}`,
    waze: `https://waze.com/ul?ll=${ll}&navigate=yes`,
  };
}

/** Hunting season reminder (general season: mid-September → end of February). */
export function isHuntingSeason(d = new Date()): boolean {
  const m = d.getMonth() + 1;
  return m >= 9 || m <= 2;
}
