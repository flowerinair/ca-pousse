import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { deleteReceivedCoin, listReceivedCoins, type ReceivedCoin } from '../services/backup';
import ShareCoin from './ShareCoin';
import { Button } from '../components/common';
import { GROUPS, groupById } from '../data/species';
import { bestPeriod, byMonth, seasons, typicalConditions } from '../engine/stats';
import { frenchDate } from '../engine/similarity';
import type { Find } from '../services/journal';
import { coinsFrom, findLikes } from '../state/learning';
import { C, ui } from '../ui/theme';

/** « Mes coins » and « Mes statistiques », computed on the phone from my journal. */
export default function JournalStats({ finds, onShowOnMap, version = 0 }: { finds: Find[]; onShowOnMap: (lat: number, lon: number) => void; version?: number }) {
  const [sharing, setSharing] = useState<string | null>(null);
  const [received, setReceived] = useState<ReceivedCoin[]>([]);
  useEffect(() => {
    listReceivedCoins().then(setReceived).catch(() => setReceived([]));
  }, [version]);
  const receivedBlock = received.length > 0 && (
    <>
      <Text style={ui.h2}>Coins partagés avec moi</Text>
      {received.map((c) => (
        <View key={c.id} style={ui.card}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>{c.groups.map((g) => groupById(g)?.nom ?? g).join(', ')}</Text>
          {!!c.note && <Text style={ui.text}>« {c.note} »</Text>}
          <Button title="Voir sur la carte" ghost onPress={() => onShowOnMap(c.lat, c.lon)} />
          <Button title="Retirer" ghost onPress={() => deleteReceivedCoin(c.id).then(() => listReceivedCoins().then(setReceived))} />
        </View>
      ))}
    </>
  );
  if (finds.length === 0) return receivedBlock || null;
  const likes = findLikes(finds);
  const coins = coinsFrom(finds).slice(0, 10);
  const months = byMonth(likes);
  const max = Math.max(1, ...months.map((m) => m.weight));
  const typical = typicalConditions(likes);
  const groups = GROUPS.filter((g) => likes.some((f) => f.groupId === g.id));
  return (
    <View style={{ gap: 12 }}>
      <Text style={ui.h2}>Mes coins</Text>
      {coins.length === 0 && <Text style={ui.muted}>Les trouvailles avec position apparaîtront ici.</Text>}
      {coins.map((c, k) => (
        <View key={`${c.lat},${c.lon}`} style={ui.card}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>
            Coin {k + 1} · {c.groups.map((g) => groupById(g)?.nom ?? g).join(', ')}
          </Text>
          <Text style={ui.muted}>
            {c.finds.length} sortie{c.finds.length > 1 ? 's' : ''}, dernière le {frenchDate(c.last)}
          </Text>
          <Button title="Voir sur la carte" ghost onPress={() => onShowOnMap(c.lat, c.lon)} />
          {sharing === `${c.lat},${c.lon}` ? (
            <ShareCoin coin={{ lat: c.lat, lon: c.lon, groups: c.groups }} onClose={() => setSharing(null)} />
          ) : (
            <Button title="🔗 Partager ce coin" ghost onPress={() => setSharing(`${c.lat},${c.lon}`)} testID={`share-${k}`} />
          )}
        </View>
      ))}
      {receivedBlock}

      <Text style={ui.h2}>Mes statistiques</Text>
      <View style={ui.card} accessibilityLabel="Trouvailles par mois">
        <Text style={ui.text}>Trouvailles par mois</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 90, gap: 3 }}>
          {months.map((m) => (
            <View key={m.month} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ width: '100%', height: Math.round((70 * m.weight) / max), backgroundColor: m.weight ? C.green : C.line, borderRadius: 3, minHeight: 2 }} />
              <Text style={{ fontSize: 10, color: C.muted }}>{m.month.slice(0, 3)}</Text>
            </View>
          ))}
        </View>
        {groups.map((g) => (
          <Text key={g.id} style={ui.text}>
            {g.nom} : meilleure période <Text style={{ fontWeight: '700' }}>{bestPeriod(likes, g.id)}</Text>
          </Text>
        ))}
      </View>
      <View style={ui.card}>
        <Text style={ui.text}>Mes saisons</Text>
        {seasons(likes).map((s) => (
          <Text key={s.year} style={ui.muted}>
            {s.year} : {s.count} sortie{s.count > 1 ? 's' : ''}, {s.first === s.last ? `le ${frenchDate(s.first)}` : `du ${frenchDate(s.first)} au ${frenchDate(s.last)}`}
          </Text>
        ))}
      </View>
      {typical.rain30 != null && (
        <View style={ui.card}>
          <Text style={ui.text}>Météo habituelle avant mes trouvailles</Text>
          <Text style={ui.muted}>
            Pluie : {Math.round(typical.rain15 ?? 0)} mm sur 15 jours, {Math.round(typical.rain30)} mm sur 30 jours
            {typical.soilTemp != null ? ` · sol à ${Math.round(typical.soilTemp)} °C` : ''}
          </Text>
          <Text style={ui.small}>L’accueil vous prévient quand la météo ressemble à celle d’une de vos sorties.</Text>
        </View>
      )}
    </View>
  );
}
