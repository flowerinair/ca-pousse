import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from '../components/common';
import { groupById } from '../data/species';
import { saveReceivedCoin } from '../services/backup';
import { unseal, type SharedCoin } from '../services/vault';
import { C, ui } from '../ui/theme';
import { inputStyle } from './Backup';

/** Opened from a share link (#coin=…): asks the password, then keeps the coin on this phone. */
export default function ReceiveCoin({ sealed, onDone }: { sealed: string; onDone: (coin: SharedCoin | null) => void }) {
  const [password, setPassword] = useState('');
  const [coin, setCoin] = useState<SharedCoin | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const open = async () => {
    try {
      setCoin(await unseal<SharedCoin>(sealed, password));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <View style={ui.page} testID="receive-coin">
      <Text style={ui.title}>Un coin partagé</Text>
      {!coin ? (
        <>
          <Text style={ui.text}>Entrez le mot de passe que la personne vous a donné.</Text>
          <TextInput placeholder="Mot de passe" value={password} onChangeText={setPassword} style={inputStyle} autoCapitalize="none" testID="receive-password" />
          <Button title="Ouvrir" onPress={open} disabled={!password} testID="receive-open" />
          {err && <Text style={ui.error}>{err}</Text>}
          <Button title="Annuler" ghost onPress={() => onDone(null)} />
        </>
      ) : (
        <View style={ui.card}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{coin.groups.map((g) => groupById(g)?.nom ?? g).join(', ')}</Text>
          {!!coin.note && <Text style={ui.text}>« {coin.note} »</Text>}
          <Text style={ui.muted}>
            {coin.lat.toFixed(5)}, {coin.lon.toFixed(5)}
          </Text>
          <Text style={ui.small}>Il reste privé : il est gardé chiffré sur ce téléphone seulement. Les champignons appartiennent au propriétaire du terrain.</Text>
          <Button title="✅ Garder ce coin et le voir sur la carte" onPress={() => saveReceivedCoin(coin).then(() => onDone(coin))} testID="receive-save" />
        </View>
      )}
    </View>
  );
}
