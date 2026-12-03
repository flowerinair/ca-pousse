import { StyleSheet } from 'react-native';

/** High-contrast palette, readable in full sun. */
export const C = {
  bg: '#fbfaf6',
  ink: '#1c1b18',
  muted: '#55524a',
  card: '#ffffff',
  line: '#dcd7ca',
  green: '#2e7d32',
  greenDark: '#1b5e20',
  red: '#b3261e',
  warnBg: '#fff4e5',
  warnInk: '#5d4000',
};

/** 5 classes, from « défavorable » to « très favorable ». Colour-blind friendly-ish (grey → yellow → greens). */
export const SCORE_COLORS = ['#bdbdbd', '#ffb300', '#c0ca33', '#43a047', '#1b5e20'] as const;
export const SCORE_LABELS = ['Défavorable', 'Peu favorable', 'Moyen', 'Favorable', 'Très favorable'] as const;

export function scoreColor(score: number): string {
  if (score >= 70) return SCORE_COLORS[4];
  if (score >= 50) return SCORE_COLORS[3];
  if (score >= 30) return SCORE_COLORS[2];
  if (score >= 10) return SCORE_COLORS[1];
  return SCORE_COLORS[0];
}

export const WEEKDAY = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
export const dayShort = (iso: string) => WEEKDAY[new Date(iso + 'T12:00:00Z').getUTCDay()];
export const dayLong = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export const ui = StyleSheet.create({
  page: { padding: 16, paddingTop: 20, paddingBottom: 120, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  title: { fontSize: 30, fontWeight: '800', color: C.ink },
  h2: { fontSize: 20, fontWeight: '700', color: C.ink, marginTop: 6 },
  text: { fontSize: 17, color: C.ink, lineHeight: 24 },
  muted: { fontSize: 15, color: C.muted, lineHeight: 21 },
  small: { fontSize: 13, color: C.muted },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: C.line },
  button: { backgroundColor: C.green, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  buttonText: { color: '#fff', fontSize: 19, fontWeight: '700' },
  buttonGhost: { backgroundColor: C.card, borderWidth: 2, borderColor: C.green },
  buttonGhostText: { color: C.greenDark },
  chip: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 2, borderColor: C.line, backgroundColor: C.card, minHeight: 48, justifyContent: 'center' },
  chipOn: { backgroundColor: C.green, borderColor: C.green },
  chipText: { fontSize: 17, color: C.ink, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  warn: { backgroundColor: C.warnBg, borderRadius: 12, padding: 12, gap: 6 },
  warnText: { fontSize: 15, color: C.warnInk, fontWeight: '600', lineHeight: 21 },
  error: { color: C.red, fontSize: 16 },
});
