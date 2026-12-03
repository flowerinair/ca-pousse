import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { Button } from '../components/common';
import { seal, shareLink, type SharedCoin } from '../services/vault';
import { C, ui } from '../ui/theme';
import { inputStyle } from './Backup';

/** Share one coin with a relative: an encrypted link + a password to give by voice or SMS separately. */
export default function ShareCoin({ coin, onClose }: { coin: SharedCoin; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const make = async () => {
    try {
      const l = shareLink(document.baseURI, await seal({ ...coin, note: note || undefined }, password));
      setLink(l);
      if (Platform.OS === 'web' && navigator.share) await navigator.share({ title: 'Un coin Ça Pousse', text: 'Ouvre ce lien, je te donne le mot de passe à part :', url: l }).catch(() => {});
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(l);
        setMsg('Lien copié.');
      }
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <View style={{ gap: 10 }} testID="share-coin">
      <Text style={ui.muted}>Le lien est chiffré : sans le mot de passe, il ne montre rien. Donnez le mot de passe à part (de vive voix, par SMS…).</Text>
      <TextInput placeholder="Mot de passe (6 caractères minimum)" value={password} onChangeText={setPassword} style={inputStyle} testID="share-password" />
      <TextInput placeholder="Petit mot (facultatif)" value={note} onChangeText={setNote} style={inputStyle} />
      <Button title="🔗 Créer le lien de partage" onPress={make} disabled={password.length < 6} testID="share-make" />
      {link && (
        <Text selectable style={{ fontSize: 13, color: C.ink }} testID="share-link">
          {link}
        </Text>
      )}
      {msg && <Text style={{ color: C.greenDark, fontWeight: '700' }}>{msg}</Text>}
      <Button title="Fermer" ghost onPress={onClose} />
    </View>
  );
}
