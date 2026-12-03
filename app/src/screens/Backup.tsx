import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { Button } from '../components/common';
import PhotoPicker from '../components/PhotoPicker';
import { makeBackup, restoreBackup } from '../services/backup';
import { parisToday } from '../services/openMeteo';
import { C, ui } from '../ui/theme';

export const inputStyle = { borderWidth: 2, borderColor: C.line, borderRadius: 12, padding: 12, fontSize: 17, backgroundColor: C.card } as const;

function download(text: string, name: string) {
  if (Platform.OS !== 'web') return;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** « Sauvegarde chiffrée » : one file protected by a password, to keep or to move to a new phone. */
export default function Backup({ onRestored }: { onRestored: () => void }) {
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      download(await makeBackup(password), `sauvegarde-ca-pousse-${parisToday()}.cpsave`);
      setMsg({ ok: true, text: 'Sauvegarde créée. Gardez le fichier (Fichiers, iCloud, Drive…) et retenez le mot de passe : sans lui, personne ne peut la lire, pas même vous.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };

  const restore = async (file: File) => {
    setBusy(true);
    try {
      const r = await restoreBackup(await file.text(), password);
      setMsg({ ok: true, text: `Restauré : ${r.finds} trouvaille(s) et ${r.coins} coin(s) partagé(s) ajoutés.` });
      onRestored();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };

  return (
    <View style={ui.card} testID="backup">
      <Text style={ui.h2}>Sauvegarde chiffrée</Text>
      <Text style={ui.muted}>Un fichier protégé par un mot de passe, pour ne rien perdre ou changer de téléphone.</Text>
      <TextInput placeholder="Mot de passe (6 caractères minimum)" value={password} onChangeText={setPassword} secureTextEntry style={inputStyle} testID="backup-password" />
      <Button title="🔒 Créer la sauvegarde" onPress={save} disabled={busy || password.length < 6} testID="backup-save" />
      <PhotoPicker label="📂 Restaurer une sauvegarde" accept=".cpsave,application/octet-stream,text/plain" camera={false} onPick={restore} testID="backup-restore" />
      {msg && <Text style={{ color: msg.ok ? C.greenDark : C.red, fontSize: 16, fontWeight: '700' }}>{msg.text}</Text>}
    </View>
  );
}
