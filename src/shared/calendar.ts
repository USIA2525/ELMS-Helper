import { formatCompactDueDate } from './dateParser';
import type { AssignmentItem, CalendarProvider, ItemMetaMap, LocalDoneMap } from './types';

export const GOOGLE_CALENDAR_IMPORT_URL =
  'https://calendar.google.com/calendar/u/0/r/settings/export';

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

function buildEventSummary(item: Pick<AssignmentItem, 'title' | 'courseName'>): string {
  return item.courseName ? `[${item.courseName}] ${item.title}` : item.title;
}

function buildEventDetails(
  item: Pick<AssignmentItem, 'title' | 'courseName' | 'url'>,
  note?: string
): string {
  return [
    item.courseName ? `科目: ${item.courseName}` : '',
    `課題: ${item.title}`,
    note ? `メモ: ${note}` : '',
    item.url ? `URL: ${item.url}` : '',
    'Moodle / ELMS Helper から追加',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Generates a zero-auth Google Calendar "Add Event" template URL.
 */
export function buildGoogleCalendarUrl(
  item: Pick<AssignmentItem, 'title' | 'courseName' | 'dueAt' | 'url'>,
  note?: string
): string {
  const startTs = item.dueAt - 30 * 60 * 1000;
  const endTs = item.dueAt;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: buildEventSummary(item),
    dates: `${formatUtcIcsDate(startTs)}/${formatUtcIcsDate(endTs)}`,
    details: buildEventDetails(item, note),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generates a zero-auth Outlook.com / Microsoft 365 Calendar deep link URL.
 */
export function buildOutlookCalendarUrl(
  item: Pick<AssignmentItem, 'title' | 'courseName' | 'dueAt' | 'url'>,
  note?: string
): string {
  const startIso = new Date(item.dueAt - 30 * 60 * 1000).toISOString();
  const endIso = new Date(item.dueAt).toISOString();

  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: buildEventSummary(item),
    startdt: startIso,
    enddt: endIso,
    body: buildEventDetails(item, note),
  });

  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

/**
 * Returns the 1-click calendar add URL for the user's preferred provider.
 */
export function buildCalendarAddUrl(
  item: Pick<AssignmentItem, 'title' | 'courseName' | 'dueAt' | 'url'>,
  provider: CalendarProvider = 'google',
  note?: string
): string {
  return provider === 'outlook'
    ? buildOutlookCalendarUrl(item, note)
    : buildGoogleCalendarUrl(item, note);
}

export interface IcsOptions {
  now?: number;
  alarmHours?: number[];
  itemMeta?: ItemMetaMap;
}

/**
 * Generates an RFC 5545 compliant .ics calendar string for bulk export,
 * with optional VALARM reminder blocks.
 */
export function buildIcsContent(
  items: AssignmentItem[],
  nowOrOptions: number | IcsOptions = Date.now()
): string {
  const opts: IcsOptions =
    typeof nowOrOptions === 'number' ? { now: nowOrOptions } : nowOrOptions;
  const now = opts.now ?? Date.now();
  const alarmHours = (opts.alarmHours ?? []).filter((h) => Number.isFinite(h) && h > 0);
  const itemMeta = opts.itemMeta ?? {};

  const dtstamp = formatUtcIcsDate(now);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Moodle ELMS Helper//Deadline Exporter//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Moodle 課題締切',
  ];

  for (const item of items) {
    const startTs = item.dueAt - 30 * 60 * 1000;
    const summary = buildEventSummary(item);
    const meta = itemMeta[item.id];
    const desc = [
      item.courseName ? `科目: ${item.courseName}` : '',
      meta?.note ? `メモ: ${meta.note}` : '',
      item.url ? `URL: ${item.url}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const safeUid = `${item.id.replace(/[^a-zA-Z0-9._-]/g, '_')}@moodle-helper.local`;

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

    for (const hours of alarmHours) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(`締切${hours}時間前: ${summary}`)}`);
      lines.push(`TRIGGER:-PT${Math.round(hours)}H`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Generates a Markdown task checklist suitable for Notion, Obsidian, or GitHub Issues.
 */
export function buildMarkdownChecklist(
  items: AssignmentItem[],
  localDone: LocalDoneMap = {},
  itemMeta: ItemMetaMap = {}
): string {
  if (items.length === 0) return '';
  const lines = items.map((item) => {
    const done = item.status === 'submitted' || Boolean(localDone[item.id]);
    const check = done ? 'x' : ' ';
    const due = formatCompactDueDate(item.dueAt);
    const meta = itemMeta[item.id];
    const priorityTag = meta?.priority === 'high' ? ' [高]' : meta?.priority === 'low' ? ' [低]' : '';
    const noteSuffix = meta?.note ? ` — ${meta.note}` : '';
    return `- [${check}]${priorityTag} [${item.title}](${item.url}) (${item.courseName} / ${due})${noteSuffix}`;
  });
  return lines.join('\n');
}
