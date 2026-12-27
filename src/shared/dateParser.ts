/**
 * Parses Moodle deadline date strings across Japanese, English, and numeric formats.
 * Returns epoch milliseconds in local timezone, or null if no valid date is found.
 */

export interface ParsedDateMatch {
  timestamp: number;
  matchedText: string;
}

const ENGLISH_MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function buildSafeTimestamp(
  year: number,
  monthIndex: number,
  day: number,
  hour: number,
  minute: number
): number | null {
  if (
    year < 2000 ||
    year > 2100 ||
    monthIndex < 0 ||
    monthIndex > 11 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  const d = new Date(year, monthIndex, day, hour, minute, 0, 0);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== monthIndex ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d.getTime();
}

function to24Hour(hour: number, ampm?: string): number {
  if (!ampm) return hour;
  const norm = ampm.toLowerCase();
  if (norm === 'pm' || norm === '午後') {
    return hour === 12 ? 12 : hour + 12;
  }
  if (norm === 'am' || norm === '午前') {
    return hour === 12 ? 0 : hour;
  }
  return hour;
}

/**
 * Normalizes full-width digits/colons/spaces to ASCII so Japanese Moodle variants parse reliably.
 */
function normalizeText(input: string): string {
  return input
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ':')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a deadline timestamp from a text snippet.
 * Supports:
 * 1. Japanese Moodle: "2027年 01月 3日(日曜日) 23:59", "2026年12月28日 (月) 午後 11:59"
 * 2. English Moodle (DMY): "Sunday, 3 January 2027, 11:59 PM", "3 Jan 2027, 23:59"
 * 3. English Moodle (MDY): "January 3, 2027, 11:59 PM"
 * 4. Slash / ISO numeric: "2027/01/03 23:59", "2027-01-03 23:59"
 */
export function parseDeadlineText(raw: string): ParsedDateMatch | null {
  if (!raw || raw.length > 300) return null;
  const text = normalizeText(raw);

  // 1. Japanese Moodle format: 2027年 01月 3日(日曜日) 23:59  or  2027年1月3日 午後11:59
  const jpRegex =
    /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日(?:\s*[（(][^）)]{1,6}[）)])?(?:\s*,?\s*(?:(午前|午後)\s*)?(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)?/i;
  const jpMatch = text.match(jpRegex);
  if (jpMatch) {
    const year = Number(jpMatch[1]);
    const month = Number(jpMatch[2]) - 1;
    const day = Number(jpMatch[3]);
    const hasTime = jpMatch[5] !== undefined && jpMatch[6] !== undefined;
    // Require time component or explicit deadline context to avoid matching arbitrary copyright years
    if (hasTime) {
      const ampm = jpMatch[4] || jpMatch[7];
      const hour = to24Hour(Number(jpMatch[5]), ampm);
      const minute = Number(jpMatch[6]);
      const ts = buildSafeTimestamp(year, month, day, hour, minute);
      if (ts !== null) {
        return { timestamp: ts, matchedText: jpMatch[0] };
      }
    }
  }

  // 2. English Moodle DMY: "Sunday, 3 January 2027, 11:59 PM" or "3 Jan 2027 23:59"
  const enDmyRegex =
    /(?:(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)[a-z]*,?\s+)?(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)/i;
  const enDmy = text.match(enDmyRegex);
  if (enDmy) {
    const day = Number(enDmy[1]);
    const monthIdx = ENGLISH_MONTHS[enDmy[2].toLowerCase()];
    const year = Number(enDmy[3]);
    if (monthIdx !== undefined) {
      const hour = to24Hour(Number(enDmy[4]), enDmy[6]);
      const minute = Number(enDmy[5]);
      const ts = buildSafeTimestamp(year, monthIdx, day, hour, minute);
      if (ts !== null) {
        return { timestamp: ts, matchedText: enDmy[0] };
      }
    }
  }

  // 3. English Moodle MDY: "January 3, 2027, 11:59 PM"
  const enMdyRegex =
    /(?:(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)[a-z]*,?\s+)?([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)/i;
  const enMdy = text.match(enMdyRegex);
  if (enMdy) {
    const monthIdx = ENGLISH_MONTHS[enMdy[1].toLowerCase()];
    const day = Number(enMdy[2]);
    const year = Number(enMdy[3]);
    if (monthIdx !== undefined) {
      const hour = to24Hour(Number(enMdy[4]), enMdy[6]);
      const minute = Number(enMdy[5]);
      const ts = buildSafeTimestamp(year, monthIdx, day, hour, minute);
      if (ts !== null) {
        return { timestamp: ts, matchedText: enMdy[0] };
      }
    }
  }

  // 4. Numeric YYYY/MM/DD HH:MM or YYYY-MM-DD HH:MM
  const numRegex = /(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))/;
  const numMatch = text.match(numRegex);
  if (numMatch) {
    const year = Number(numMatch[1]);
    const month = Number(numMatch[2]) - 1;
    const day = Number(numMatch[3]);
    const hour = Number(numMatch[4]);
    const minute = Number(numMatch[5]);
    const ts = buildSafeTimestamp(year, month, day, hour, minute);
    if (ts !== null) {
      return { timestamp: ts, matchedText: numMatch[0] };
    }
  }

  return null;
}

/**
 * Formats epoch ms into a clean compact Japanese date string: "12/28(月) 23:59"
 */
export function formatCompactDueDate(timestamp: number): string {
  const d = new Date(timestamp);
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const w = weekdays[d.getDay()];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day}(${w}) ${hh}:${mm}`;
}
