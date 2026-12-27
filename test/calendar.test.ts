import { describe, expect, it } from 'vitest';
import { buildGoogleCalendarUrl, buildIcsContent } from '../src/shared/calendar';
import type { AssignmentItem } from '../src/shared/types';

const origin = 'https://lms.example.ac.jp';
const sampleItem: AssignmentItem = {
  id: 'moodle-101',
  title: '第5回レポート',
  courseName: 'オペレーティングシステム',
  dueAt: Date.UTC(2027, 0, 3, 14, 59, 0),
  url: `${origin}/mod/assign/view.php?id=101`,
  origin,
  status: 'unsubmitted',
  source: 'moodle-ajax',
};

describe('calendar helpers', () => {
  it('builds a valid Google Calendar template URL without OAuth', () => {
    const url = buildGoogleCalendarUrl(sampleItem);
    const parsed = new URL(url);
    expect(parsed.hostname).toBe('calendar.google.com');
    expect(parsed.searchParams.get('action')).toBe('TEMPLATE');
    expect(parsed.searchParams.get('text')).toBe('[オペレーティングシステム] 第5回レポート');
    expect(parsed.searchParams.get('dates')).toBe('20270103T142900Z/20270103T145900Z');
    expect(parsed.searchParams.get('details')).toContain(sampleItem.url);
  });

  it('generates RFC 5545 compliant .ics content', () => {
    const ics = buildIcsContent([sampleItem], Date.UTC(2026, 11, 27, 0, 0, 0));
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('BEGIN:VEVENT\r\n');
    expect(ics).toContain('UID:moodle-101@elms-helper.local\r\n');
    expect(ics).toContain('DTSTART:20270103T142900Z\r\n');
    expect(ics).toContain('DTEND:20270103T145900Z\r\n');
    expect(ics).toContain('SUMMARY:[オペレーティングシステム] 第5回レポート\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');
  });
});
