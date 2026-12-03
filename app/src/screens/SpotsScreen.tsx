import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Chips, GroupChips, ScoreBadge, openUrl } from '../components/common';
import { bestSpots } from '../engine/gridScore';
import { scoreLabel } from '../engine/score';
import { addDays } from '../engine/util';
import { routeLinks } from '../services/device';
import { useApp } from '../state/AppState';
import { useGridScores } from '../state/useScores';
import { C, dayShort, ui } from '../ui/theme';

const RADII = [2, 5, 10, 20, 40].map((km) => ({ id: km, label: `${km} km` }));

export default function SpotsScreen({ onShowOnMap }: { onShowOnMap: (lat: number, lon: number) => void }) {
  const app = useApp();
  const [radius, setRadius] = useState(10);
  const [day, setDay] = useState(0);
  const date = addDays(app.today, day);
  const res = useGridScores(app.grid, app.areaWeather, app.groupId, date);
  const from = app.focus ?? (app.position ? { lat: app.position.lat, lon: app.position.lon } : null);
  const spots = useMemo(() => (res && from && app.grid ? bestSpots(res.scores, app.grid, from, radius, 15) : []), [res, from?.lat, from?.lon, radius, app.grid]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = Array.from({ length: 8 }, (_, k) => ({ id: k, label: k === 0 ? 'Auj.' : dayShort(addDays(app.today, k)) }));

  return (
    <View style={ui.page}>
      <Text style={ui.title}>Meilleurs coins</Text>
      <GroupChips value={app.groupId} onChange={app.setGroupId} />
      <Chips items={days} value={day} onChange={setDay} />
      <Chips items={RADII} value={radius} onChange={setRadius} />
      {!from && <Text style={ui.text}>Utilisez « Autour de moi » sur l’accueil pour classer les coins par distance.</Text>}
      {from && !res && <Text style={ui.muted}>Chargement des cartes…</Text>}
      {from && res && spots.length === 0 && <Text style={ui.text}>Aucune zone favorable à moins de {radius} km pour ce jour.</Text>}
      {spots.map((s, k) => {
        const links = routeLinks(s.lat, s.lon);
        return (
          <View key={`${s.lat},${s.lon}`} style={ui.card}>
            <View style={ui.row}>
              <ScoreBadge score={s.score} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>
                  {k + 1}. {scoreLabel(s.score)}
                </Text>
                <Text style={ui.muted}>à {s.distanceKm.toString().replace('.', ',')} km à vol d’oiseau</Text>
                {app.grid && <Text style={ui.muted}>{app.grid.forestLabel(s.cellIndex)}</Text>}
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <RouteButton label="Voir sur la carte" onPress={() => onShowOnMap(s.lat, s.lon)} />
              <RouteButton label="Google Maps" onPress={() => openUrl(links.google)} />
              <RouteButton label="Plans" onPress={() => openUrl(links.apple)} />
              <RouteButton label="Waze" onPress={() => openUrl(links.waze)} />
            </View>
          </View>
        );
      })}
      <Text style={ui.small}>Zones d’environ 500 m. Les champignons appartiennent au propriétaire du terrain : vérifiez l’accès et les règles locales.</Text>
    </View>
  );
}

function RouteButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ borderWidth: 2, borderColor: C.green, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 48, justifyContent: 'center' }} accessibilityRole="button">
      <Text style={{ color: C.greenDark, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
