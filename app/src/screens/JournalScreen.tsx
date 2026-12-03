import { useCallback, useEffect, useState } from 'react';
import { Image, Platform, Text, TextInput, View } from 'react-native';
import { Button, Chips, GroupChips } from '../components/common';
import PhotoPicker from '../components/PhotoPicker';
import { groupById } from '../data/species';
import { getPosition, type Position } from '../services/device';
import { attachPendingWeather, deleteFind, exportJson, listFinds, newId, resizePhoto, saveFind, type Find } from '../services/journal';
import { parisToday } from '../services/openMeteo';
import { useApp } from '../state/AppState';
import { C, dayLong, ui } from '../ui/theme';
import Backup from './Backup';
import JournalStats from './JournalStats';

const QUANTITIES: Find['quantity'][] = ['quelques', 'un panier', 'beaucoup'];

function rain(f: Find, days: number): number | null {
  if (!f.weather) return null;
  return Math.round(f.weather.slice(-days).reduce((s, d) => s + (d.precipMm ?? 0), 0));
}

export default function JournalScreen({ onShowOnMap }: { onShowOnMap: (lat: number, lon: number) => void }) {
  const app = useApp();
  const [finds, setFinds] = useState<Find[]>([]);
  const [draft, setDraft] = useState<Find | null>(null);
  const [pos, setPos] = useState<Position | null>(null);
  const [posError, setPosError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => listFinds().then(setFinds).catch(() => setFinds([])), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  // When the network is back, attach the weather of the 30 previous days.
  useEffect(() => {
    if (!app.online) return;
    attachPendingWeather().then((n) => { if (n > 0) refresh(); });
  }, [app.online, refresh]);

  // Step 1 (1 tap): open the form; the GPS position is taken immediately in the background.
  const start = () => {
    setSaved(null);
    setPos(null);
    setPosError(null);
    setDraft({ id: newId(), createdAt: new Date().toISOString(), date: parisToday(), lat: null, lon: null, accuracyM: null, groupId: app.favorites[0] ?? 'cepes', quantity: 'quelques', note: '', weatherStatus: 'pending' });
    getPosition(20000)
      .then(setPos)
      .catch((e) => setPosError(e.message));
  };

  // Step 2 (1 tap): save.
  const save = async () => {
    if (!draft) return;
    const f: Find = { ...draft, lat: pos?.lat ?? app.position?.lat ?? null, lon: pos?.lon ?? app.position?.lon ?? null, accuracyM: pos?.accuracy ?? null };
    await saveFind(f);
    setDraft(null);
    setSaved(`Trouvaille enregistrée${f.lat == null ? ' (sans position)' : ''}.`);
    await refresh();
    if (app.online) attachPendingWeather().then((n) => { if (n > 0) refresh(); });
  };

  const doExport = async () => {
    const json = await exportJson();
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `carnet-ca-pousse-${parisToday()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  if (draft)
    return (
      <View style={ui.page}>
        <Text style={ui.title}>Nouvelle trouvaille</Text>
        <Text style={ui.muted}>
          {pos ? `📍 Position prise (± ${Math.round(pos.accuracy ?? 0)} m)` : posError ? `📍 ${posError}` : '📍 Recherche de la position…'}
          {!app.online ? ' · hors réseau, la météo sera ajoutée plus tard' : ''}
        </Text>
        <GroupChips value={draft.groupId} onChange={(groupId) => setDraft({ ...draft, groupId })} />
        <Chips items={QUANTITIES.map((q) => ({ id: q, label: q }))} value={draft.quantity} onChange={(quantity) => setDraft({ ...draft, quantity })} />
        <Button title="✅ Enregistrer" onPress={save} testID="save-find" />
        <Text style={ui.small}>Facultatif :</Text>
        <PhotoPicker onPick={async (file) => setDraft({ ...draft, photo: await resizePhoto(file) })} label={draft.photo ? '📷 Changer la photo' : '📷 Ajouter une photo'} />
        {draft.photo && <Image source={{ uri: draft.photo }} style={{ width: '100%', height: 200, borderRadius: 12 }} resizeMode="cover" />}
        <TextInput
          placeholder="Note (lieu-dit, au pied des châtaigniers…)"
          value={draft.note}
          onChangeText={(note) => setDraft({ ...draft, note })}
          multiline
          style={{ borderWidth: 2, borderColor: C.line, borderRadius: 12, padding: 12, fontSize: 17, minHeight: 80, backgroundColor: C.card }}
        />
        <Button title="Annuler" ghost onPress={() => setDraft(null)} />
      </View>
    );

  return (
    <View style={ui.page}>
      <Text style={ui.title}>Mon carnet</Text>
      <Button title="＋ Nouvelle trouvaille" onPress={start} testID="new-find" />
      {saved && <Text style={{ color: C.greenDark, fontSize: 17, fontWeight: '700' }}>{saved}</Text>}
      <Text style={ui.small}>Privé : vos trouvailles restent chiffrées sur ce téléphone. Rien n’est envoyé.</Text>
      {finds.length === 0 && <Text style={ui.text}>Aucune trouvaille pour l’instant.</Text>}
      <JournalStats finds={finds} onShowOnMap={onShowOnMap} version={version} />
      {finds.length > 0 && <Text style={ui.h2}>Mes trouvailles</Text>}
      {finds.map((f) => (
        <View key={f.id} style={ui.card}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>
            {groupById(f.groupId)?.nom ?? f.groupId} · {f.quantity}
          </Text>
          <Text style={ui.muted}>
            {dayLong(f.date)}
            {f.lat != null ? ` · ${f.lat.toFixed(4)}, ${f.lon!.toFixed(4)}` : ' · sans position'}
          </Text>
          {f.photo && <Image source={{ uri: f.photo }} style={{ width: '100%', height: 160, borderRadius: 12 }} resizeMode="cover" />}
          {!!f.note && <Text style={ui.text}>{f.note}</Text>}
          <Text style={ui.small}>
            {f.weatherStatus === 'ok'
              ? `Météo rattachée : ${rain(f, 7)} mm de pluie sur 7 jours, ${rain(f, 30)} mm sur 30 jours avant.`
              : f.weatherStatus === 'pending'
                ? 'Météo : sera rattachée au retour du réseau.'
                : 'Météo indisponible pour cette date.'}
          </Text>
          {confirmDelete === f.id ? (
            <Button title="Confirmer la suppression" onPress={() => deleteFind(f.id).then(() => (setConfirmDelete(null), refresh()))} />
          ) : (
            <Button title="Supprimer" ghost onPress={() => setConfirmDelete(f.id)} />
          )}
        </View>
      ))}
      {finds.length > 0 && <Button title="⬇️ Exporter mon carnet (fichier lisible)" ghost onPress={doExport} />}
      <Backup onRestored={() => (refresh(), setVersion((v) => v + 1))} />
    </View>
  );
}
