import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView from './src/components/MapView';
import { GROUPS, SPECIES, groupById, speciesFile } from './src/data/species';
import { scoreLabel, scoreWeek, summarySentence } from './src/engine';
import type { DailyWeather, HabitatCell, ScoreResult } from './src/engine';
import { fetchWeather, parisToday, snapToWeatherCell, type LatLon } from './src/services/openMeteo';

const C = {
  bg: '#fbfaf6',
  ink: '#1c1b18',
  muted: '#5b5850',
  card: '#ffffff',
  line: '#e4e0d6',
  green: '#2e7d32',
  red: '#b3261e',
};

/** 5 classes, from « défavorable » to « très favorable ». */
export function scoreColor(score: number): string {
  if (score >= 70) return '#1b5e20';
  if (score >= 50) return '#43a047';
  if (score >= 30) return '#c0ca33';
  if (score >= 10) return '#ffb300';
  return '#bdbdbd';
}

const WEEKDAY = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const dayShort = (iso: string) => WEEKDAY[new Date(iso + 'T12:00:00Z').getUTCDay()];

/** Phase 0: the forest map is not computed yet, so the habitat is "unknown" (neutral 0.5). */
function unknownHabitat(p: LatLon): HabitatCell {
  return { arbres: {}, roche: null, ph: null, altitude: null, pente: null, exposition: null, lisiere: false, latitude: p.lat };
}

export default function App() {
  const [groupId, setGroupId] = useState('cepes');
  const [point, setPoint] = useState<LatLon | null>(null);
  const [weather, setWeather] = useState<DailyWeather[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'locating' | 'loading' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [dayIndex, setDayIndex] = useState(0);
  const today = parisToday();

  const locate = useCallback(async () => {
    setStatus('locating');
    setError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') throw new Error('Localisation refusée. Touchez la carte pour choisir une zone.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setPoint({ lat: pos.coords.latitude, lon: pos.coords.longitude });
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    if (!point) return;
    let cancelled = false;
    setStatus('loading');
    fetchWeather([snapToWeatherCell(point)])
      .then(([w]) => {
        if (cancelled) return;
        setWeather(w);
        setStatus('idle');
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus('error');
        setError(`Météo indisponible (${e instanceof Error ? e.message : e}). Vérifiez la connexion.`);
      });
    return () => {
      cancelled = true;
    };
  }, [point]);

  const group = groupById(groupId)!;
  const week: ScoreResult[] = useMemo(
    () => (point && weather ? scoreWeek(group, SPECIES, { habitat: unknownHabitat(point), weather, today }) : []),
    [group, point, weather, today],
  );
  const selected = week[Math.min(dayIndex, week.length - 1)];

  return (
    <View style={s.root}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.page}>
        <Text style={s.title} accessibilityRole="header">
          Ça pousse ?
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {GROUPS.map((g) => (
            <Pressable key={g.id} onPress={() => setGroupId(g.id)} style={[s.chip, g.id === groupId && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: g.id === groupId }}>
              <Text style={[s.chipText, g.id === groupId && s.chipTextOn]}>{g.nom}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {!point && (
          <Pressable onPress={locate} style={s.bigButton} accessibilityRole="button">
            <Text style={s.bigButtonText}>📍 Autour de moi</Text>
          </Pressable>
        )}
        {(status === 'locating' || status === 'loading') && <ActivityIndicator size="large" color={C.green} style={{ marginVertical: 12 }} />}
        {error && <Text style={s.error}>{error}</Text>}

        {selected && (
          <View style={s.card}>
            <Text style={s.sentence}>{summarySentence(group, week, today)}</Text>
            <View style={s.scoreRow}>
              <View style={[s.scoreBadge, { backgroundColor: scoreColor(selected.score) }]}>
                <Text style={s.scoreNum}>{selected.score}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.scoreLabel}>{scoreLabel(selected.score)}</Text>
                <Text style={s.muted}>
                  {selected.date === today ? "Aujourd'hui" : dayShort(selected.date) + ' ' + selected.date.slice(8)} · confiance {selected.confidence}
                </Text>
              </View>
            </View>

            <View style={s.week}>
              {week.map((r, k) => (
                <Pressable key={r.date} onPress={() => setDayIndex(k)} style={[s.day, k === dayIndex && s.dayOn]} accessibilityLabel={`${r.date} score ${r.score}`}>
                  <View style={[s.bar, { height: 8 + r.score * 0.6, backgroundColor: scoreColor(r.score) }]} />
                  <Text style={s.dayText}>{k === 0 ? 'auj.' : dayShort(r.date)}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={s.h2}>Pourquoi ce score ?</Text>
            {selected.reasons.map((r) => (
              <Text key={r.text} style={s.reason}>
                {r.kind === 'plus' ? '✓ ' : r.kind === 'moins' ? '✗ ' : 'ℹ︎ '}
                {r.text}
              </Text>
            ))}
            <Text style={s.note}>
              Version d’essai : la carte des forêts (essences, sol, altitude) n’est pas encore calculée, donc le score plafonne à 50 et ne tient compte que de la saison et de la météo de la zone.
            </Text>
          </View>
        )}

        <Text style={s.h2}>Zone météo</Text>
        <Text style={s.muted}>Touchez la carte pour choisir une autre zone (carré d’environ 3 km).</Text>
        <MapView point={point} onSelect={setPoint} height={340} />

        <View style={s.warn}>
          <Text style={s.warnText}>⚠️ {speciesFile.messageSecurite}</Text>
          <Text style={s.small}>{speciesFile.messageEstimation}</Text>
          <Text style={s.small}>{speciesFile.messageLegal}</Text>
        </View>
        <Text style={s.small}>Météo : Open-Meteo.com (CC BY 4.0) · Fond de carte : © IGN</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  page: { padding: 16, paddingTop: 48, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  title: { fontSize: 34, fontWeight: '800', color: C.ink },
  chips: { gap: 8, paddingVertical: 4 },
  chip: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 2, borderColor: C.line, backgroundColor: C.card, minHeight: 48, justifyContent: 'center' },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
  chipText: { fontSize: 17, color: C.ink, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  bigButton: { backgroundColor: C.green, borderRadius: 16, paddingVertical: 18, alignItems: 'center', minHeight: 60 },
  bigButtonText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  error: { color: C.red, fontSize: 16 },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: C.line },
  sentence: { fontSize: 20, fontWeight: '700', color: C.ink },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreBadge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  scoreNum: { color: '#fff', fontSize: 28, fontWeight: '800' },
  scoreLabel: { fontSize: 18, fontWeight: '700', color: C.ink },
  muted: { fontSize: 15, color: C.muted },
  week: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4 },
  day: { alignItems: 'center', flex: 1, paddingVertical: 6, borderRadius: 8, minHeight: 48, justifyContent: 'flex-end' },
  dayOn: { backgroundColor: '#eef4ee' },
  bar: { width: 18, borderRadius: 6 },
  dayText: { fontSize: 13, color: C.muted, marginTop: 4 },
  h2: { fontSize: 19, fontWeight: '700', color: C.ink, marginTop: 6 },
  reason: { fontSize: 17, color: C.ink },
  note: { fontSize: 14, color: C.muted, fontStyle: 'italic' },
  warn: { backgroundColor: '#fff4e5', borderRadius: 12, padding: 12, gap: 6, marginTop: 8 },
  warnText: { fontSize: 15, color: '#5d4000', fontWeight: '600' },
  small: { fontSize: 13, color: C.muted },
});
