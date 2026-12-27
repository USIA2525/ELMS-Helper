import {
  ALARM_NAMES,
  DYNAMIC_CONTENT_SCRIPT_IDS,
  URGENCY_THRESHOLDS_MS,
} from '../shared/constants';
import { computeCountdown } from '../shared/countdown';
import { formatCompactDueDate } from '../shared/dateParser';
import { originToMatchPattern } from '../shared/domainUtils';
import {
  getDeadlineCache,
  getLocalDoneMap,
  getNotifiedMap,
  getSettings,
  saveNotifiedMap,
} from '../shared/storage';

const CHECK_PERIOD_MINUTES = 15;
const NOTIFY_WINDOW_MS = 20 * 60 * 1000; // 20-min tolerance window around lead time

// Map notification ID -> assignment URL so clicking opens the exact page
const notificationUrlMap = new Map<string, string>();

async function ensureAlarmRegistered(): Promise<void> {
  const existing = await chrome.alarms.get(ALARM_NAMES.CHECK_DEADLINES);
  if (!existing) {
    await chrome.alarms.create(ALARM_NAMES.CHECK_DEADLINES, {
      periodInMinutes: CHECK_PERIOD_MINUTES,
      delayInMinutes: 1,
    });
  }
}

async function syncDynamicContentScripts(): Promise<void> {
  try {
    const settings = await getSettings();
    const grantedOrigins: string[] = [];

    for (const origin of settings.customDomains) {
      const pattern = originToMatchPattern(origin);
      const hasPerm = await chrome.permissions.contains({ origins: [pattern] });
      if (hasPerm) {
        grantedOrigins.push(pattern);
      }
    }

    // Unregister previous dynamic scripts before re-registering
    const registered = await chrome.scripting.getRegisteredContentScripts({
      ids: [DYNAMIC_CONTENT_SCRIPT_IDS.DARK_MODE, DYNAMIC_CONTENT_SCRIPT_IDS.MAIN],
    });
    if (registered.length > 0) {
      await chrome.scripting.unregisterContentScripts({
        ids: registered.map((s) => s.id),
      });
    }

    if (grantedOrigins.length === 0) return;

    await chrome.scripting.registerContentScripts([
      {
        id: DYNAMIC_CONTENT_SCRIPT_IDS.DARK_MODE,
        matches: grantedOrigins,
        js: ['content/earlyDarkMode.js'],
        css: ['styles/dark-mode.css'],
        runAt: 'document_start',
      },
      {
        id: DYNAMIC_CONTENT_SCRIPT_IDS.MAIN,
        matches: grantedOrigins,
        js: ['content/index.js'],
        css: ['styles/content.css'],
        runAt: 'document_idle',
      },
    ]);
  } catch {
    // Fail-open
  }
}

async function checkDeadlinesAndUpdateBadge(): Promise<void> {
  try {
    const [settings, cache, localDone, notifiedMap] = await Promise.all([
      getSettings(),
      getDeadlineCache(),
      getLocalDoneMap(),
      getNotifiedMap(),
    ]);

    const items = cache?.items ?? [];
    const now = Date.now();
    const hiddenTerms = settings.hiddenCourses.map((c) => c.trim().toLowerCase()).filter(Boolean);

    let urgentCount = 0;
    let notifiedChanged = false;

    for (const item of items) {
      const isDone = item.status === 'submitted' || Boolean(localDone[item.id]);
      if (isDone) continue;

      const courseLower = item.courseName.toLowerCase();
      if (hiddenTerms.some((term) => courseLower.includes(term))) continue;

      const diff = item.dueAt - now;
      if (diff > 0 && diff <= URGENCY_THRESHOLDS_MS.URGENT) {
        urgentCount++;
      }

      if (!settings.enableNotifications || diff <= 0) continue;

      for (const leadHour of settings.notifyLeadHours) {
        const leadMs = leadHour * 60 * 60 * 1000;
        // Fire when remaining time enters (leadMs - NOTIFY_WINDOW_MS, leadMs]
        if (diff <= leadMs && diff > Math.max(0, leadMs - NOTIFY_WINDOW_MS)) {
          const key = `${item.id}:${leadHour}`;
          if (notifiedMap[key]) continue;

          notifiedMap[key] = now;
          notifiedChanged = true;

          const cd = computeCountdown(item.dueAt, now);
          const notifId = `elms-helper:${item.id}:${leadHour}:${now}`;
          notificationUrlMap.set(notifId, item.url);

          await chrome.notifications.create(notifId, {
            type: 'basic',
            iconUrl: 'icons/icon128.png',
            title: `課題締切リマインダー (${cd.label})`,
            message: `[${item.courseName}] ${item.title}\n締切: ${formatCompactDueDate(item.dueAt)}`,
            priority: leadHour <= 6 ? 2 : 1,
          });
        }
      }
    }

    if (notifiedChanged) {
      await saveNotifiedMap(notifiedMap);
    }

    // Update extension action badge
    if (settings.enableBadgeCount && urgentCount > 0) {
      await chrome.action.setBadgeText({ text: String(urgentCount) });
      await chrome.action.setBadgeBackgroundColor({ color: '#e11d48' });
    } else {
      await chrome.action.setBadgeText({ text: '' });
    }
  } catch {
    // Fail-open
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureAlarmRegistered();
  void syncDynamicContentScripts();
  void checkDeadlinesAndUpdateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureAlarmRegistered();
  void syncDynamicContentScripts();
  void checkDeadlinesAndUpdateBadge();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAMES.CHECK_DEADLINES) {
    void checkDeadlinesAndUpdateBadge();
  }
});

chrome.notifications.onClicked.addListener((notificationId) => {
  const url = notificationUrlMap.get(notificationId);
  if (url) {
    void chrome.tabs.create({ url });
    notificationUrlMap.delete(notificationId);
  }
  void chrome.notifications.clear(notificationId);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'ELMS_HELPER_CACHE_UPDATED') {
    void checkDeadlinesAndUpdateBadge().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === 'ELMS_HELPER_SYNC_DOMAINS') {
    void syncDynamicContentScripts().then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
