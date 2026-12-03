import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, openUrl } from '../components/common';
import MapView from '../components/MapView';
import { bearingDeg, haversineKm } from '../engine/gridScore';
import { formatCoords, getPosition, isHuntingSeason, loadPref, requestCompassPermission, savePref, watchHeading, watchPosition, type Position } from '../services/device';
import type { LatLon } from '../services/openMeteo';
import { C, ui } from '../ui/theme';

export default function SafetyScreen() {
  const [car, setCar] = useState<LatLon | null>(() => loadPref<LatLon | null>('car', null));
  const [pos, setPos] = useState<Position | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [compassOn, setCompassOn] = useState(false);
  const [tracking, setTracking] = useState<boolean>(() => loadPref('tracking', false));
  const [track, setTrack] = useState<LatLon[]>(() => loadPref<LatLon[]>('track', []));
  const [msg, setMsg] = useState<string | null>(null);
  const trackRef = useRef(track);
  trackRef.current = track;

  // Live position while this screen is open (needed for distance, compass and track).
  useEffect(
    () =>
      watchPosition(
        (p) => {
          setPos(p);
          if (loadPref('tracking', false)) {
            const last = trackRef.current[trackRef.current.length - 1];
            if (!last || haversineKm(last, p) > 0.015) {
              const next = [...trackRef.current, { lat: p.lat, lon: p.lon }].slice(-5000);
              setTrack(next);
              savePref('track', next);
            }
          }
        },
        (e) => setMsg(e.message),
      ),
    [],
  );

  useEffect(() => (compassOn ? watchHeading(setHeading) : undefined), [compassOn]);

  const saveCar = async () => {
    try {
      const p = pos ?? (await getPosition());
      const c = { lat: p.lat, lon: p.lon };
      setCar(c);
      savePref('car', c);
      setMsg('Position de la voiture enregistrée.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const toggleTrack = () => {
    const next = !tracking;
    setTracking(next);
    savePref('tracking', next);
    if (next) {
      setTrack([]);
      savePref('track', []);
    }
  };

  const startCompass = async () => {
    const ok = await requestCompassPermission();
    setCompassOn(ok);
    if (!ok) setMsg('Boussole indisponible : autorisez « Mouvement et orientation » quand Safari le demande.');
  };

  const dist = car && pos ? haversineKm(pos, car) : null;
  const bearing = car && pos ? bearingDeg(pos, car) : null;
  const arrow = bearing != null && heading != null ? (bearing - heading + 360) % 360 : null;
  const coords = pos ? formatCoords(pos.lat, pos.lon) : null;

  return (
    <View style={ui.page}>
      <Text style={ui.title}>Sécurité</Text>

      <View style={[ui.card, { alignItems: 'center' }]}>
        <Text style={ui.h2}>Ma position</Text>
        {coords ? (
          <>
            <Text selectable style={{ fontSize: 30, fontWeight: '800', color: C.ink, textAlign: 'center' }} testID="coords">
              {coords.decimal}
            </Text>
            <Text selectable style={{ fontSize: 20, color: C.ink, textAlign: 'center' }}>
              {coords.dms}
            </Text>
            <Text style={ui.small}>Précision ± {Math.round(pos!.accuracy ?? 0)} m</Text>
          </>
        ) : (
          <Text style={ui.muted}>Recherche de la position…</Text>
        )}
        <Button title="📞 Appeler le 112" onPress={() => openUrl('tel:112')} />
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>🚗 Retour à la voiture</Text>
        {!car && <Text style={ui.text}>Enregistrez la position de la voiture en arrivant.</Text>}
        <Button title={car ? 'Ma voiture est ici (remplacer)' : 'Ma voiture est ici'} ghost={!!car} onPress={saveCar} testID="save-car" />
        {car && dist != null && (
          <Text style={{ fontSize: 26, fontWeight: '800', color: C.ink, textAlign: 'center' }}>
            {dist < 1 ? `${Math.round(dist * 1000)} m` : `${dist.toFixed(1).replace('.', ',')} km`} {bearing != null && `· cap ${Math.round(bearing)}°`}
          </Text>
        )}
        {car && !compassOn && <Button title="🧭 Activer la boussole" onPress={startCompass} />}
        {car && compassOn && (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <View style={{ width: 180, height: 180, borderRadius: 90, borderWidth: 4, borderColor: C.green, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 110, color: C.greenDark, transform: [{ rotate: `${arrow ?? 0}deg` }] }} accessibilityLabel="Flèche vers la voiture">
                ↑
              </Text>
            </View>
            <Text style={ui.muted}>{arrow == null ? 'Tenez le téléphone à plat…' : 'Suivez la flèche, téléphone à plat.'}</Text>
          </View>
        )}
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>👣 Trace GPS</Text>
        <Text style={ui.muted}>Enregistre votre chemin tant que l’écran est allumé et l’appli ouverte (limite des iPhone pour les applis web).</Text>
        <Button title={tracking ? '⏹ Arrêter la trace' : '▶️ Démarrer la trace'} ghost={tracking} onPress={toggleTrack} />
        {track.length > 1 && <Text style={ui.small}>{track.length} points enregistrés</Text>}
        <MapView point={pos ? { lat: pos.lat, lon: pos.lon } : null} markers={car ? [{ ...car, label: 'Voiture', color: '#c62828' }] : []} track={track} center={pos ? { lat: pos.lat, lon: pos.lon } : null} height={260} />
      </View>

      {msg && <Text style={ui.muted}>{msg}</Text>}

      {isHuntingSeason() && (
        <View style={ui.warn}>
          <Text style={ui.warnText}>🦺 Période de chasse : portez des vêtements de couleur vive (orange) et renseignez-vous sur les battues du jour.</Text>
        </View>
      )}
      <View style={ui.warn}>
        <Text style={ui.warnText}>Prévenez un proche de votre itinéraire. En été, vérifiez l’accès aux massifs (risque incendie).</Text>
      </View>
    </View>
  );
}
