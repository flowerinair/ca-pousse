import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { loadPref, savePref } from '../services/device';
import { C, ui } from '../ui/theme';
import { Button } from './common';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Android (Chrome): « Installer l'appli » button. iPhone (Safari): how to add it to the home screen. */
export default function InstallHint() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(() => loadPref('installHintHidden', false));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const on = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (Platform.OS !== 'web' || hidden) return null;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  if (standalone) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (!evt && !ios) return null;
  const hide = () => {
    savePref('installHintHidden', true);
    setHidden(true);
  };
  return (
    <View style={[ui.card, { borderColor: C.green }]} testID="install-hint">
      <Text style={ui.text}>Installez l’appli sur l’écran d’accueil : elle s’ouvrira comme une vraie appli, même sans réseau.</Text>
      {evt ? (
        <Button title="📲 Installer l’appli" onPress={() => evt.prompt().then(() => setEvt(null))} />
      ) : (
        <Text style={ui.muted}>Dans Safari : bouton Partager (carré avec une flèche) → « Sur l’écran d’accueil » → Ajouter.</Text>
      )}
      <Button title="Plus tard" ghost onPress={hide} />
    </View>
  );
}
