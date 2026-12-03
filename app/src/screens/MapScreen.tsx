import { useEffect, useMemo, useState } from 'react';
import { loadRules, rulesAt } from '../services/rules';
import { ActivityIndicator, Text, View } from 'react-native';
import { Chips, GroupChips, Legend, Reasons, ScoreSummary } from '../components/common';
import MapView from '../components/MapView';
import { SPECIES, groupById } from '../data/species';
import { addDays } from '../engine/util';
import { explainCell } from '../state/around';
import { useApp } from '../state/AppState';
import { useGridScores } from '../state/useScores';
import type { LatLon } from '../services/openMeteo';
import { C, dayShort, ui } from '../ui/theme';
import OfflineZone from './OfflineZone';

export default function MapScreen({ initialDay = 0 }: { initialDay?: number }) {
  const app = useApp();
  const [day, setDay] = useState(initialDay);
  const [tapped, setTapped] = useState<LatLon | null>(null);
  const date = addDays(app.today, day);
  const res = useGridScores(app.grid, app.areaWeather, app.groupId, date);
  const group = groupById(app.groupId)!;

  const explanation = useMemo(() => {
    if (!tapped || !app.grid || !app.areaWeather) return null;
    const i = app.grid.indexOf(tapped.lat, tapped.lon);
    if (i < 0) return { outside: true as const };
    if (!app.grid.isForest(i) && !SPECIES.some((sp) => group.especes.includes(sp.id) && (sp.arbres.prairie ?? 0) > 0)) return { notForest: true as const };
    return { r: explainCell(app.grid, app.areaWeather, group, i, date, app.today) };
  }, [tapped, app.grid, app.areaWeather, group, date, app.today]);

  const days = Array.from({ length: 8 }, (_, k) => ({ id: k, label: k === 0 ? "Auj." : `${dayShort(addDays(app.today, k))} ${addDays(app.today, k).slice(8)}` }));
  const me = app.position ? { lat: app.position.lat, lon: app.position.lon } : null;
  const [rules, setRules] = useState<Awaited<ReturnType<typeof loadRules>> | null>(null);
  const rulesCenter = tapped ?? app.focus ?? me;
  const rulesKey = rulesCenter ? `${Math.round(rulesCenter.lat * 20)},${Math.round(rulesCenter.lon * 20)}` : '';
  useEffect(() => {
    if (!rulesCenter || !app.online) return;
    let cancelled = false;
    loadRules(rulesCenter.lat, rulesCenter.lon).then((fc) => !cancelled && setRules(fc));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesKey, app.online]);
  const placeRules = tapped ? (rules ? rulesAt(rules, tapped.lat, tapped.lon) : ['Règles d’accès non chargées (pas de réseau) : considérez que le terrain est privé tant que vous n’avez pas vérifié.']) : [];

  const onSelect = (p: LatLon) => {
    setTapped(p);
    // Tapping outside the loaded département loads the one under the finger.
    if (!app.grid || app.grid.indexOf(p.lat, p.lon) < 0) app.setFocus(p);
  };

  return (
    <View style={ui.page}>
      <Text style={ui.title}>Carte</Text>
      <GroupChips value={app.groupId} onChange={app.setGroupId} />
      <Chips items={days} value={day} onChange={setDay} />
      {!app.grid && app.gridStatus !== 'loading' && (
        <Text style={ui.text}>
          {app.index.length === 0 ? 'Les cartes des forêts sont en cours de calcul.' : 'Pas encore de carte des forêts pour cette zone.'} Touchez la carte pour choisir une zone, ou utilisez « Autour de moi » sur l’accueil.
        </Text>
      )}
      {(app.gridStatus === 'loading' || app.weatherStatus === 'loading') && (
        <View style={ui.row}>
          <ActivityIndicator color={C.green} />
          <Text style={ui.muted}>{app.gridStatus === 'loading' ? 'Chargement de la carte des forêts…' : 'Chargement de la météo de la zone…'}</Text>
        </View>
      )}
      <MapView point={tapped} onSelect={onSelect} overlay={res?.overlay ?? null} markers={me ? [{ ...me, label: 'Moi', color: '#1565c0' }] : []} center={tapped ? null : (app.focus ?? me)} height={430} rules={rules} />
      <Legend />
      {explanation && 'r' in explanation && explanation.r && (
        <View style={ui.card} testID="why">
          <Text style={ui.h2}>Pourquoi ce score ?</Text>
          <ScoreSummary r={explanation.r} extra={<Text style={ui.muted}>{explanation.r.forestLabel}</Text>} />
          <Reasons reasons={explanation.r.reasons} />
          <Text style={ui.small}>Zone de 100 m × 100 m. Estimation, pas une garantie.</Text>
        </View>
      )}
      {tapped && (
        <View style={ui.card} testID="rules">
          <Text style={ui.h2}>Règles d’accès ici</Text>
          {placeRules.map((t) => (
            <Text key={t} style={ui.text}>
              • {t}
            </Text>
          ))}
          <Text style={ui.small}>Contours bleus : forêts publiques (ONF). Contours rouges : parcs, réserves et espaces protégés. Pensez aussi aux arrêtés préfectoraux (risque incendie) et à la chasse. Information indicative, à vérifier sur place.</Text>
        </View>
      )}
      {explanation && 'notForest' in explanation && <Text style={ui.muted}>Ici, pas de forêt cartographiée (ou coupe récente).</Text>}
      {!tapped && res && <Text style={ui.muted}>Touchez une zone colorée pour comprendre son score.</Text>}
      <OfflineZone />
      <Text style={ui.small}>Météo : Open-Meteo.com (CC BY 4.0) · Forêts, relief : © IGN · Géologie : © BRGM · Forêts publiques : ONF / IGN</Text>
    </View>
  );
}
