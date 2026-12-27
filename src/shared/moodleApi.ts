import type { AssignmentItem } from './types';

interface MoodleAjaxResponse<T> {
  error: boolean;
  data?: T;
  exception?: { message?: string };
}

interface MoodleActionEvent {
  id: number;
  name: string;
  timesort?: number;
  timestart?: number;
  modulename?: string;
  url?: string;
  overdue?: boolean;
  course?: {
    fullname?: string;
    shortname?: string;
  };
  action?: {
    name?: string;
    url?: string;
    actionable?: boolean;
  };
}

interface MoodleTimesortData {
  events?: MoodleActionEvent[];
}

/**
 * Safely extracts Moodle's sesskey from the DOM without injecting into MAIN world.
 */
export function extractSesskeyFromDocument(doc: Document): string | null {
  // 1. Hidden input field (most Moodle forms & search bars)
  const input = doc.querySelector<HTMLInputElement>('input[name="sesskey"]');
  if (input?.value && /^[A-Za-z0-9]{6,32}$/.test(input.value)) {
    return input.value;
  }

  // 2. Logout or action link query parameter
  const link = doc.querySelector<HTMLAnchorElement>('a[href*="sesskey="]');
  const rawHref = link?.getAttribute('href') || link?.href;
  if (rawHref) {
    try {
      const baseOrigin =
        doc.location?.origin && doc.location.origin !== 'null'
          ? doc.location.origin
          : 'https://lms.example.ac.jp';
      const url = new URL(rawHref, baseOrigin);
      const key = url.searchParams.get('sesskey');
      if (key && /^[A-Za-z0-9]{6,32}$/.test(key)) {
        return key;
      }
    } catch {
      // ignore malformed URL
    }
  }

  // 3. Inline script M.cfg JSON (read-only regex scan, never eval)
  const scripts = doc.querySelectorAll('script:not([src])');
  for (const script of Array.from(scripts)) {
    const text = script.textContent;
    if (!text || !text.includes('sesskey')) continue;
    const match = text.match(/["']sesskey["']\s*:\s*["']([A-Za-z0-9]{6,32})["']/);
    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}

/**
 * Converts Moodle calendar/action event objects into normalized AssignmentItems.
 */
export function parseMoodleEvents(events: MoodleActionEvent[], origin: string): AssignmentItem[] {
  const seen = new Set<string>();
  const items: AssignmentItem[] = [];

  for (const ev of events) {
    const epochSec = ev.timesort ?? ev.timestart;
    if (!epochSec || typeof epochSec !== 'number') continue;

    const id = `moodle-${ev.id}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const rawUrl = ev.action?.url || ev.url || `${origin}/my/`;
    let normalizedUrl = rawUrl;
    try {
      normalizedUrl = new URL(rawUrl, origin).toString();
    } catch {
      normalizedUrl = `${origin}/my/`;
    }

    const courseName = (ev.course?.fullname || ev.course?.shortname || '未分類コース').trim();
    const title = (ev.name || '無題の課題').trim();

    items.push({
      id,
      title,
      courseName,
      dueAt: epochSec * 1000,
      url: normalizedUrl,
      origin,
      moduleName: ev.modulename,
      // Action events returned by Moodle timesort are actionable (unsubmitted) items
      status: 'unsubmitted',
      source: 'moodle-ajax',
    });
  }

  return items.sort((a, b) => a.dueAt - b.dueAt);
}

/**
 * Fetches upcoming & recently overdue action events via Moodle's standard AJAX endpoint
 * using the existing logged-in browser session (same-origin cookies only, zero external requests).
 */
export async function fetchMoodleDeadlines(
  origin: string,
  sesskey: string,
  fetchFn: typeof fetch = fetch
): Promise<AssignmentItem[]> {
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - 7 * 24 * 60 * 60;  // include up to 7 days overdue
  const toSec = nowSec + 90 * 24 * 60 * 60;   // next 90 days

  // Primary: core_calendar_get_action_events_by_timesort (Moodle 3.3+ / 3.5+ / 4.x)
  try {
    const endpoint = `${origin}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}&info=core_calendar_get_action_events_by_timesort`;
    const res = await fetchFn(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify([
        {
          index: 0,
          methodname: 'core_calendar_get_action_events_by_timesort',
          args: {
            limitnum: 50,
            timesortfrom: fromSec,
            timesortto: toSec,
            limittononsuspendedevents: true,
          },
        },
      ]),
    });

    if (res.ok) {
      const payload = (await res.json()) as MoodleAjaxResponse<MoodleTimesortData>[];
      const first = payload?.[0];
      if (first && !first.error && Array.isArray(first.data?.events)) {
        return parseMoodleEvents(first.data.events, origin);
      }
    }
  } catch {
    // Fall through to secondary endpoint
  }

  // Fallback: core_calendar_get_calendar_upcoming_view (works on some restricted Moodle configs)
  try {
    const endpoint = `${origin}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}&info=core_calendar_get_calendar_upcoming_view`;
    const res = await fetchFn(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify([
        {
          index: 0,
          methodname: 'core_calendar_get_calendar_upcoming_view',
          args: {},
        },
      ]),
    });

    if (res.ok) {
      const payload = (await res.json()) as MoodleAjaxResponse<MoodleTimesortData>[];
      const first = payload?.[0];
      if (first && !first.error && Array.isArray(first.data?.events)) {
        return parseMoodleEvents(first.data.events, origin);
      }
    }
  } catch {
    // Fail open -> caller will use DOM fallback
  }

  return [];
}
