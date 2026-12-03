import { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, Reasons, ScoreSummary, WeekBars } from '../components/common';
import { groupById, speciesFile } from '../data/species';
import { scoreLabel, summarySentence } from '../engine/score';
import { alertsFrom, downloadIcs, googleCalendarUrl, isAndroid, weeklyReminderIcs } from '../services/reminder';
import { openUrl } from '../components/common';
import InstallHint from '../components/InstallHint';
import { aroundWeek } from '../state/around';
import { learningSentence, useFinds } from '../state/learning';
import type { Find } from '../services/journal';
import { useApp } from '../state/AppState';
import { C, dayLong, ui } from '../ui/theme';

type Week = ReturnType<typeof aroundWeek>;

function GroupCard({ groupId, week, onOpenMap, finds }: { groupId: string; week: Week; onOpenMap: (groupId: string, day: number) => void; finds: Find[] }) {
  const app = useApp();
  const [day, setDay] = useState(0);
  const group = groupById(groupId)!;
  if (week.length === 0) return null;
  const r = week[Math.min(day, week.length - 1)];
  const learned = r.score < 30 ? null : learningSentence(finds, groupId, app.pointWeather, r.date);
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
  const center = app.focus ?? (app.position ? { lat: app.position.lat, lon: app.position.lon } : null);
  const weeks = useMemo(
    () =>
      app.favorites.map((groupId) => ({
        groupId,
        week: center ? aroundWeek({ group: groupById(groupId)!, today: app.today, center, pointWeather: app.pointWeather, grid: app.grid, areaWeather: app.areaWeather }) : [],
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app.favorites, app.today, center?.lat, center?.lon, app.pointWeather, app.grid, app.areaWeather],
  );
  const alerts = alertsFrom(weeks);
  return (
    <View style={ui.page}>
      <Text style={ui.title} accessibilityRole="header">
        Ça pousse ?
      </Text>
      <InstallHint />
      {!app.online && <Text style={ui.warnText}>Hors réseau : scores calculés avec la dernière météo enregistrée.</Text>}
      {!hasPlace && <Text style={ui.text}>Indiquez où vous êtes pour voir les chances de pousse dans les forêts autour de vous (5 km).</Text>}
      <Button title={hasPlace ? '📍 Actualiser ma position' : '📍 Autour de moi'} ghost={!!hasPlace} onPress={app.locate} testID="locate" />
      {app.focus && <Text style={ui.muted}>Zone choisie sur la carte (et non votre position).</Text>}
      {app.error && <Text style={ui.error}>{app.error}</Text>}
      {hasPlace && !app.pointWeather && <ActivityIndicator size="large" color={C.green} />}
      {app.gridStatus === 'loading' && <Text style={ui.muted}>Chargement de la carte des forêts…</Text>}
      {alerts.length > 0 && (
        <View style={[ui.card, { backgroundColor: C.green }]} testID="alert-banner">
          <Text style={{ fontSize: 22, fontWeight: '800', color: '#fff' }}>🍄 Ça pousse autour de vous !</Text>
          {alerts.map((a) => (
            <Text key={a.groupId} style={{ fontSize: 18, color: '#fff' }}>
              {groupById(a.groupId)?.nom} : {scoreLabel(a.score).toLowerCase()} {a.date === app.today ? "aujourd'hui" : dayLong(a.date)} ({a.score}/100)
            </Text>
          ))}
        </View>
      )}
      {weeks.map(({ groupId, week }) => (
        <GroupCard key={groupId} groupId={groupId} week={week} onOpenMap={onOpenMap} finds={finds} />
      ))}
      {hasPlace && (
        <View style={ui.card}>
          <Text style={ui.text}>Rappel chaque jeudi à 19 h pour préparer le week-end</Text>
          <Text style={ui.small}>Ajouté au calendrier du téléphone. Rien n’est envoyé.</Text>
          <Button title="📅 Ajouter le rappel au calendrier" ghost onPress={() => (isAndroid() ? openUrl(googleCalendarUrl(document.baseURI)) : downloadIcs(weeklyReminderIcs(document.baseURI)))} testID="reminder" />
        </View>
      )}
      <View style={ui.warn}>
        <Text style={ui.warnText}>⚠️ {speciesFile.messageSecurite}</Text>
        <Text style={ui.small}>{speciesFile.messageEstimation}</Text>
      </View>
    </View>
  );
}
