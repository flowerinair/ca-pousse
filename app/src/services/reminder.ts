/** Weekly calendar reminder (.ics) — no server, nothing sent: the phone's calendar does the alert. */

export function weeklyReminderIcs(appUrl: string, now = new Date()): string {
  // Next Thursday from today (Paris), 19:00 local time.
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7 || 7));
  const day = d.toISOString().slice(0, 10).replace(/-/g, '');
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ca Pousse//FR',
    'BEGIN:VEVENT',
    `UID:ca-pousse-rappel-${day}@ca-pousse`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Paris:${day}T190000`,
    'DURATION:PT10M',
    'RRULE:FREQ=WEEKLY;BYDAY=TH',
    'SUMMARY:Ça pousse ? Regarder le bulletin du week-end',
    `DESCRIPTION:Ouvrir l'appli : ${appUrl}`,
    `URL:${appUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    'DESCRIPTION:Ça pousse ? Regarder le bulletin du week-end',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** Groups whose best day of the week reaches the threshold: [{ groupId, date, score }]. */
export function alertsFrom(weeks: { groupId: string; week: { date: string; score: number }[] }[], threshold = 50) {
  return weeks
    .map(({ groupId, week }) => {
      const best = week.reduce<{ date: string; score: number } | null>((b, d) => (!b || d.score > b.score ? d : b), null);
      return best && best.score >= threshold ? { groupId, date: best.date, score: best.score } : null;
    })
    .filter((x): x is { groupId: string; date: string; score: number } => x != null)
    .sort((a, b) => b.score - a.score);
}

export function downloadIcs(ics: string, filename = 'rappel-ca-pousse.ics'): void {
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
