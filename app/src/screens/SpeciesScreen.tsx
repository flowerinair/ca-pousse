import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../components/common';
import { GROUPS, SPECIES, speciesFile } from '../data/species';
import { TREE_LABELS } from '../engine/habitat';
import type { Species } from '../engine/types';
import { C, ui } from '../ui/theme';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthOf = (doy: number) => MONTHS[new Date(Date.UTC(2026, 0, ((doy - 1 + 365) % 365) + 1)).getUTCMonth()];

function SpeciesSheet({ sp }: { sp: Species }) {
  const trees = Object.entries(sp.arbres)
    .filter(([, w]) => w >= 0.6)
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => TREE_LABELS[c] ?? c);
  const soil = sp.sol.calcaire >= 0.8 && sp.sol.siliceux >= 0.8 ? 'calcaire ou siliceux' : sp.sol.calcaire > sp.sol.siliceux ? 'plutôt calcaire' : 'plutôt siliceux (acide)';
  return (
    <View style={ui.card}>
      <Text style={{ fontSize: 21, fontWeight: '800', color: C.ink }}>{sp.nom}</Text>
      <Text style={[ui.muted, { fontStyle: 'italic' }]}>{sp.scientifique}</Text>
      <Text style={ui.text}>
        <Text style={{ fontWeight: '700' }}>Saison : </Text>
        {monthOf(sp.saison.debut)} → {monthOf(sp.saison.fin)}, surtout {monthOf(sp.saison.picDebut)} → {monthOf(sp.saison.picFin)}
      </Text>
      <Text style={ui.text}>
        <Text style={{ fontWeight: '700' }}>Arbres associés : </Text>
        {trees.join(', ')}
      </Text>
      <Text style={ui.text}>
        <Text style={{ fontWeight: '700' }}>Sol : </Text>
        {soil}
      </Text>
      <Text style={ui.text}>
        <Text style={{ fontWeight: '700' }}>Altitude : </Text>
        surtout {sp.altitude.optMin}–{sp.altitude.optMax} m (jusqu’à {sp.altitude.max} m)
      </Text>
      <Text style={ui.text}>
        <Text style={{ fontWeight: '700' }}>Conditions favorables : </Text>
        {sp.conditionsFavorables} Pousse en général {sp.meteo.delaiPousseJours[0]} à {sp.meteo.delaiPousseJours[1]} jours après une bonne pluie, sol entre {sp.meteo.tempSol[1]} et {sp.meteo.tempSol[2]} °C.
      </Text>
      <View style={{ backgroundColor: '#fdecea', borderRadius: 12, padding: 12, gap: 8 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: '#8a1c14' }}>☠️ Confusions dangereuses</Text>
        {sp.confusions.map((c) => (
          <Text key={c.nom} style={[ui.text, { color: '#5b130d' }]}>
            <Text style={{ fontWeight: '700' }}>
              {c.nom}
              {c.scientifique ? ` (${c.scientifique})` : ''} — {c.danger}.{' '}
            </Text>
            {c.indice}
          </Text>
        ))}
        {sp.avertissementSpecifique && <Text style={[ui.text, { color: '#5b130d', fontWeight: '700' }]}>{sp.avertissementSpecifique}</Text>}
      </View>
      <View style={ui.warn}>
        <Text style={ui.warnText}>⚠️ {speciesFile.messageSecurite}</Text>
      </View>
    </View>
  );
}

export default function SpeciesScreen() {
  const [open, setOpen] = useState<string | null>(null);
  const group = GROUPS.find((g) => g.id === open);
  if (group)
    return (
      <View style={ui.page}>
        <Button title="← Toutes les fiches" ghost onPress={() => setOpen(null)} />
        <Text style={ui.title}>{group.nom}</Text>
        {SPECIES.filter((s) => group.especes.includes(s.id)).map((s) => (
          <SpeciesSheet key={s.id} sp={s} />
        ))}
        <Text style={ui.small}>Fiches de travail, à faire relire par un mycologue avant toute diffusion. L’appli ne fait aucune identification.</Text>
      </View>
    );
  return (
    <View style={ui.page}>
      <Text style={ui.title}>Fiches espèces</Text>
      <View style={ui.warn}>
        <Text style={ui.warnText}>⚠️ {speciesFile.messageSecurite}</Text>
      </View>
      {GROUPS.map((g) => (
        <Pressable key={g.id} onPress={() => setOpen(g.id)} style={[ui.card, { paddingVertical: 18 }]} accessibilityRole="button">
          <Text style={{ fontSize: 19, fontWeight: '700', color: C.ink }}>{g.nom} ›</Text>
        </Pressable>
      ))}
    </View>
  );
}
