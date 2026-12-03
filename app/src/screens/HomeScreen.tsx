import { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, Reasons, ScoreSummary, WeekBars } from '../components/common';
import { groupById, speciesFile } from '../data/species';
import { summarySentence } from '../engine/score';
import { aroundWeek } from '../state/around';
import { learningSentence, useFinds } from '../state/learning';
import type { Find } from '../services/journal';
import { useApp } from '../state/AppState';
import { C, dayLong, ui } from '../ui/theme';

function GroupCard({ groupId, onOpenMap, finds }: { groupId: string; onOpenMap: (groupId: string, day: number) => void; finds: Find[] }) {
  const app = useApp();
  const [day, setDay] = useState(0);
  const group = groupById(groupId)!;
  const center = app.focus ?? (app.position ? { lat: app.position.lat, lon: app.position.lon } : null);
  const week = useMemo(
    () => (center ? aroundWeek({ group, today: app.today, center, pointWeather: app.pointWeather, grid: app.grid, areaWeather: app.areaWeather }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [group, app.today, center?.lat, center?.lon, app.pointWeather, app.grid, app.areaWeather],
  );
  if (week.length === 0) return null;
  const r = week[Math.min(day, week.length - 1)];
  const learned = learningSentence(finds, groupId, app.pointWeather, r.date);
  return (
    <View style={ui.card} testID={`card-${groupId}`}>
      <Text style={{ fontSize: 21, fontWeight: '800', color: C.ink }}>{summarySentence(group, week, app.today)}</Text>
      <ScoreSummary r={r} extra={<Text style={ui.muted}>{day === 0 ? "Aujourd'hui" : dayLong(r.date)}</Text>} />
      <WeekBars week={week} selected={day} onSelect={setDay} />
      {learned && <Text style={{ fontSize: 17, fontWeight: '700', color: C.greenDark }} testID={`learned-${groupId}`}>📒 {learned}</Text>}
      <Text style={[ui.h2, { marginTop: 0, fontSize: 17 }]}>Pourquoi ?</Text>
      <Reasons reasons={r.reasons.slice(0, 4)} />
      {r.habitatUnknown && <Text style={ui.small}>Carte des forêts pas encore disponible ici : le score ne tient compte que de la saison et de la météo (50 au maximum).</Text>}
      <Button title="Voir la carte" ghost onPress={() => onOpenMap(groupId, day)} />
    </View>
  );
}

export default function HomeScreen({ onOpenMap }: { onOpenMap: (groupId: string, day: number) => void }) {
  const app = useApp();
  const hasPlace = app.focus || app.position;
  const finds = useFinds();
  return (
    <View style={ui.page}>
      <Text style={ui.title} accessibilityRole="header">
        Ça pousse ?
      </Text>
      {!app.online && <Text style={ui.warnText}>Hors réseau : scores calculés avec la dernière météo enregistrée.</Text>}
      {!hasPlace && <Text style={ui.text}>Indiquez où vous êtes pour voir les chances de pousse dans les forêts autour de vous (5 km).</Text>}
      <Button title={hasPlace ? '📍 Actualiser ma position' : '📍 Autour de moi'} ghost={!!hasPlace} onPress={app.locate} testID="locate" />
      {app.focus && <Text style={ui.muted}>Zone choisie sur la carte (et non votre position).</Text>}
      {app.error && <Text style={ui.error}>{app.error}</Text>}
      {hasPlace && !app.pointWeather && <ActivityIndicator size="large" color={C.green} />}
      {app.gridStatus === 'loading' && <Text style={ui.muted}>Chargement de la carte des forêts…</Text>}
      {app.favorites.map((id) => (
        <GroupCard key={id} groupId={id} onOpenMap={onOpenMap} finds={finds} />
      ))}
      <View style={ui.warn}>
        <Text style={ui.warnText}>⚠️ {speciesFile.messageSecurite}</Text>
        <Text style={ui.small}>{speciesFile.messageEstimation}</Text>
      </View>
    </View>
  );
}
