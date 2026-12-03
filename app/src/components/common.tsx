import type { ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { GROUPS } from '../data/species';
import type { Reason, ScoreResult } from '../engine/types';
import { scoreLabel } from '../engine/score';
import { C, SCORE_COLORS, SCORE_LABELS, dayShort, scoreColor, ui } from '../ui/theme';

export function Button({ title, onPress, ghost, disabled, testID }: { title: string; onPress: () => void; ghost?: boolean; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [ui.button, ghost && ui.buttonGhost, { opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}
    >
      <Text style={[ui.buttonText, ghost && ui.buttonGhostText]}>{title}</Text>
    </Pressable>
  );
}

export function Chips<T extends string | number>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {items.map((it) => (
        <Pressable key={String(it.id)} onPress={() => onChange(it.id)} style={[ui.chip, it.id === value && ui.chipOn]} accessibilityRole="button" accessibilityState={{ selected: it.id === value }}>
          <Text style={[ui.chipText, it.id === value && ui.chipTextOn]}>{it.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function GroupChips({ value, onChange, only }: { value: string; onChange: (id: string) => void; only?: string[] }) {
  const items = GROUPS.filter((g) => !only || only.length === 0 || only.includes(g.id)).map((g) => ({ id: g.id, label: g.nom }));
  return <Chips items={items} value={value} onChange={onChange} />;
}

export function ScoreBadge({ score, size = 72 }: { score: number; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: scoreColor(score), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: score >= 30 && score < 50 ? C.ink : '#fff', fontSize: size * 0.38, fontWeight: '800' }}>{score}</Text>
    </View>
  );
}

export function WeekBars({ week, selected, onSelect }: { week: ScoreResult[]; selected: number; onSelect: (k: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
      {week.map((r, k) => (
        <Pressable
          key={r.date}
          onPress={() => onSelect(k)}
          style={{ alignItems: 'center', flex: 1, paddingVertical: 6, borderRadius: 8, minHeight: 56, justifyContent: 'flex-end', backgroundColor: k === selected ? '#eef4ee' : 'transparent' }}
          accessibilityLabel={`${dayShort(r.date)} : ${r.score} sur 100`}
        >
          <Text style={{ fontSize: 12, color: C.muted }}>{r.score}</Text>
          <View style={{ width: 18, borderRadius: 6, height: 6 + r.score * 0.6, backgroundColor: scoreColor(r.score) }} />
          <Text style={{ fontSize: 13, color: C.muted, marginTop: 4, fontWeight: k === selected ? '700' : '400' }}>{k === 0 ? 'auj.' : dayShort(r.date)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Reasons({ reasons }: { reasons: Reason[] }) {
  return (
    <View style={{ gap: 6 }}>
      {reasons.map((r) => (
        <Text key={r.text} style={[ui.text, { color: r.kind === 'moins' ? '#8a1c14' : C.ink }]}>
          {r.kind === 'plus' ? '✓ ' : r.kind === 'moins' ? '✗ ' : 'ℹ︎ '}
          {r.text.charAt(0).toUpperCase() + r.text.slice(1)}
        </Text>
      ))}
    </View>
  );
}

export function ScoreSummary({ r, extra }: { r: ScoreResult; extra?: ReactNode }) {
  return (
    <View style={ui.row}>
      <ScoreBadge score={r.score} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 19, fontWeight: '700', color: C.ink }}>{scoreLabel(r.score)}</Text>
        <Text style={ui.muted}>Confiance {r.confidence}</Text>
        {extra}
      </View>
    </View>
  );
}

export function Legend() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {SCORE_COLORS.map((c, k) => (
        <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: c }} />
          <Text style={ui.small}>{SCORE_LABELS[k]}</Text>
        </View>
      ))}
    </View>
  );
}

export function openUrl(url: string) {
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
  else Linking.openURL(url);
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={ui.h2}>{title}</Text>
      {children}
    </View>
  );
}
