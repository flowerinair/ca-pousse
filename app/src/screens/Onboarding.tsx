import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../components/common';
import { GROUPS, speciesFile } from '../data/species';
import { useApp } from '../state/AppState';
import { C, ui } from '../ui/theme';

/** 3 screens: choose species → allow location → go. */
export default function Onboarding() {
  const app = useApp();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>(app.favorites);

  if (step === 0)
    return (
      <View style={ui.page}>
        <Text style={ui.title}>Bienvenue 🍄</Text>
        <Text style={ui.text}>1/3 · Quels champignons cherchez-vous ?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {GROUPS.map((g) => {
            const on = picked.includes(g.id);
            return (
              <Pressable key={g.id} onPress={() => setPicked(on ? picked.filter((x) => x !== g.id) : [...picked, g.id])} style={[ui.chip, on && ui.chipOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Text style={[ui.chipText, on && ui.chipTextOn]}>
                  {on ? '✓ ' : ''}
                  {g.nom}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Button
          title="Suivant"
          disabled={picked.length === 0}
          onPress={() => {
            app.setFavorites(picked);
            app.setGroupId(picked[0]);
            setStep(1);
          }}
        />
      </View>
    );

  if (step === 1)
    return (
      <View style={ui.page}>
        <Text style={ui.title}>Votre position</Text>
        <Text style={ui.text}>2/3 · L’appli utilise votre position pour montrer les forêts autour de vous. Elle reste sur votre téléphone.</Text>
        <Button
          title="📍 Autoriser la localisation"
          onPress={async () => {
            await app.locate();
            setStep(2);
          }}
        />
        <Button title="Plus tard" ghost onPress={() => setStep(2)} />
      </View>
    );

  return (
    <View style={ui.page}>
      <Text style={ui.title}>C’est parti !</Text>
      <Text style={ui.text}>3/3 · À retenir :</Text>
      <View style={ui.warn}>
        <Text style={ui.warnText}>⚠️ {speciesFile.messageSecurite}</Text>
      </View>
      <Text style={ui.text}>• {speciesFile.messageEstimation}</Text>
      <Text style={ui.text}>• {speciesFile.messageLegal}</Text>
      <Text style={ui.text}>• Pour l’installer : dans Safari, bouton Partager → « Sur l’écran d’accueil ».</Text>
      <Button title="Commencer" onPress={app.finishOnboarding} testID="start" />
      <Text style={[ui.small, { color: C.muted }]}>Vos trouvailles et vos coins restent sur ce téléphone.</Text>
    </View>
  );
}
