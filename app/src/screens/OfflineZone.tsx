import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Chips } from '../components/common';
import { findDepartement, habitatUrls } from '../services/habitat';
import { clearZones, downloadZone, estimateMb, savedZones, tilesAround } from '../services/offlineZone';
import { useApp } from '../state/AppState';
import { C, ui } from '../ui/theme';

const RADII = [3, 5, 10].map((km) => ({ id: km, label: `${km} km` }));

/** « Télécharger cette zone » : map, forests and weather kept on the phone for the woods. */
export default function OfflineZone() {
  const app = useApp();
  const [radius, setRadius] = useState(5);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [zones, setZones] = useState(savedZones());
  const cancel = useRef({ cancelled: false });
  const center = app.focus ?? (app.position ? { lat: app.position.lat, lon: app.position.lon } : null);
  if (!center) return null;
  const tiles = tilesAround(center.lat, center.lon, radius).length;

  const start = async () => {
    cancel.current = { cancelled: false };
    setMessage(null);
    setProgress({ done: 0, total: tiles });
    const dep = findDepartement(app.index, center.lat, center.lon);
    try {
      const r = await downloadZone(center, radius, dep ? habitatUrls(dep.id) : [], (done, total) => setProgress({ done, total }), cancel.current);
      setMessage(
        cancel.current.cancelled
          ? 'Téléchargement arrêté.'
          : r.failed === 0
            ? 'Zone enregistrée : la carte, les forêts et la météo du jour marchent sans réseau.'
            : `Zone enregistrée, sauf ${r.failed} morceaux de carte (réessayez avec du réseau).`,
      );
    } catch (e) {
      setMessage((e as Error).message);
    }
    setProgress(null);
    setZones(savedZones());
  };

  return (
    <View style={ui.card} testID="offline-zone">
      <Text style={ui.h2}>Pour la forêt sans réseau</Text>
      <Text style={ui.muted}>Téléchargez la zone avant de partir (de préférence en wifi).</Text>
      <Chips items={RADII} value={radius} onChange={setRadius} />
      {progress ? (
        <>
          <Text style={ui.text}>
            Téléchargement… {Math.round((100 * progress.done) / Math.max(1, progress.total))} %
          </Text>
          <Button title="Arrêter" ghost onPress={() => (cancel.current.cancelled = true)} />
        </>
      ) : (
        <Button title={`⬇️ Télécharger cette zone (≈ ${estimateMb(tiles)} Mo)`} onPress={start} testID="download-zone" />
      )}
      {message && <Text style={{ color: C.greenDark, fontSize: 16, fontWeight: '700' }}>{message}</Text>}
      {zones.length > 0 && !progress && (
        <>
          <Text style={ui.small}>
            {zones.length} zone{zones.length > 1 ? 's' : ''} enregistrée{zones.length > 1 ? 's' : ''} sur ce téléphone.
          </Text>
          <Button title="Effacer les zones enregistrées" ghost onPress={() => clearZones().then(() => setZones([]))} />
        </>
      )}
    </View>
  );
}
