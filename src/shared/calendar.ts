import type { AssignmentItem } from './types';

function formatUtcIcsDate(timestamp: number): string {
  const d = new Date(timestamp);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Generates a zero-auth, zero-API Google Calendar "Add Event" template URL.
 * Event window is set to [dueAt - 30min, dueAt] so it stands out right before the deadline.
 */
export function buildGoogleCalendarUrl(item: Pick<AssignmentItem, 'title' | 'courseName' | 'dueAt' | 'url'>): string {
  const startTs = item.dueAt - 30 * 60 * 1000;
  const endTs = item.dueAt;
  const summary = item.courseName ? `[${item.courseName}] ${item.title}` : item.title;
  const detailsLines = [
    item.courseName ? `科目: ${item.courseName}` : '',
    `課題: ${item.title}`,
    item.url ? `URL: ${item.url}` : '',
    'ELMS Helper から追加',
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: summary,
    dates: `${formatUtcIcsDate(startTs)}/${formatUtcIcsDate(endTs)}`,
    details: detailsLines.join('\n'),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generates an RFC 5545 compliant .ics calendar string for bulk export.
 */
export function buildIcsContent(items: AssignmentItem[], now: number = Date.now()): string {
  const dtstamp = formatUtcIcsDate(now);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ELMS Helper//Moodle Deadline Exporter//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ELMS 課題締切',
  ];

  for (const item of items) {
    const startTs = item.dueAt - 30 * 60 * 1000;
    const summary = item.courseName ? `[${item.courseName}] ${item.title}` : item.title;
    const desc = [
      item.courseName ? `科目: ${item.courseName}` : '',
      item.url ? `URL: ${item.url}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const safeUid = `${item.id.replace(/[^a-zA-Z0-9._-]/g, '_')}@elms-helper.local`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${safeUid}`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART:${formatUtcIcsDate(startTs)}`);
    lines.push(`DTEND:${formatUtcIcsDate(item.dueAt)}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (desc) {
      lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    }
    if (item.url) {
      lines.push(`URL:${item.url}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
