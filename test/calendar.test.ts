import { describe, expect, it } from 'vitest';
import {
  buildCalendarAddUrl,
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildMarkdownChecklist,
  buildOutlookCalendarUrl,
} from '../src/shared/calendar';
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
    const url = buildGoogleCalendarUrl(sampleItem, 'PDF形式で提出');
    const parsed = new URL(url);
    expect(parsed.hostname).toBe('calendar.google.com');
    expect(parsed.searchParams.get('action')).toBe('TEMPLATE');
    expect(parsed.searchParams.get('text')).toBe('[オペレーティングシステム] 第5回レポート');
    expect(parsed.searchParams.get('dates')).toBe('20270103T142900Z/20270103T145900Z');
    expect(parsed.searchParams.get('details')).toContain('PDF形式で提出');
  });

  it('builds a valid Outlook Calendar deeplink URL', () => {
    const url = buildOutlookCalendarUrl(sampleItem, 'GitHub提出');
    const parsed = new URL(url);
    expect(parsed.hostname).toBe('outlook.live.com');
    expect(parsed.searchParams.get('subject')).toBe('[オペレーティングシステム] 第5回レポート');
    expect(parsed.searchParams.get('body')).toContain('GitHub提出');
    expect(buildCalendarAddUrl(sampleItem, 'outlook')).toContain('outlook.live.com');
  });

  it('generates RFC 5545 compliant .ics content with VALARM reminders', () => {
    const ics = buildIcsContent([sampleItem], {
      now: Date.UTC(2026, 11, 27, 0, 0, 0),
      alarmHours: [24, 6],
      itemMeta: { 'moodle-101': { note: '要見直し' } },
    });
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('BEGIN:VEVENT\r\n');
    expect(ics).toContain('UID:moodle-101@moodle-helper.local\r\n');
    expect(ics).toContain('DTSTART:20270103T142900Z\r\n');
    expect(ics).toContain('DTEND:20270103T145900Z\r\n');
    expect(ics).toContain('SUMMARY:[オペレーティングシステム] 第5回レポート\r\n');
    expect(ics).toContain('要見直し');
    expect(ics).toContain('TRIGGER:-PT24H\r\n');
    expect(ics).toContain('TRIGGER:-PT6H\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');
  });

  it('exports a clean Markdown checklist with priority and note', () => {
    const md = buildMarkdownChecklist(
      [sampleItem],
      {},
      { 'moodle-101': { priority: 'high', note: 'GitHub確認' } }
    );
    expect(md).toContain('- [ ] [高] [第5回レポート](');
    expect(md).toContain('— GitHub確認');
  });
});
