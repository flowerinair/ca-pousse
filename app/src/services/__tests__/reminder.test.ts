import { describe, expect, it } from 'vitest';
import { alertsFrom, weeklyReminderIcs } from '../reminder';

describe('alertes « ça pousse »', () => {
  it('weekly Thursday 19h reminder', () => {
    const ics = weeklyReminderIcs('https://x.test/app/', new Date('2026-12-03T10:00:00Z')); // a Thursday
    expect(ics).toContain('DTSTART;TZID=Europe/Paris:20261210T190000');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=TH');
    expect(ics).toContain('BEGIN:VALARM');
  });
  it('keeps groups above the threshold, best first', () => {
    const a = alertsFrom([
      { groupId: 'cepes', week: [{ date: 'd0', score: 40 }, { date: 'd3', score: 66 }] },
      { groupId: 'girolle', week: [{ date: 'd0', score: 72 }] },
      { groupId: 'morilles', week: [{ date: 'd0', score: 10 }] },
    ]);
    expect(a).toEqual([
      { groupId: 'girolle', date: 'd0', score: 72 },
      { groupId: 'cepes', date: 'd3', score: 66 },
    ]);
  });
});

import { googleCalendarUrl } from '../reminder';
describe('rappel Android', () => {
  it('Google Agenda link, weekly on Thursday', () => {
    const u = new URL(googleCalendarUrl('https://x.test/', new Date('2026-12-03T10:00:00Z')));
    expect(u.searchParams.get('dates')).toBe('20261210T190000/20261210T191000');
    expect(u.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;BYDAY=TH');
  });
});
