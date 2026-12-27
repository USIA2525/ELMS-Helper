import { buildGoogleCalendarUrl, buildIcsContent } from '../shared/calendar';
import { computeCountdown } from '../shared/countdown';
import { formatCompactDueDate } from '../shared/dateParser';
import { normalizeMoodleOrigin, originToMatchPattern } from '../shared/domainUtils';
import {
  getDeadlineCache,
  getLocalDoneMap,
  getSettings,
  saveSettings,
  toggleLocalDone,
} from '../shared/storage';
import { applyUiTheme } from '../shared/theme';
import type { AssignmentItem, DarkModeSetting, LocalDoneMap } from '../shared/types';

const listEl = document.getElementById('deadline-list') as HTMLUListElement;
const searchEl = document.getElementById('search-input') as HTMLInputElement;
const darkSelectEl = document.getElementById('dark-mode-select') as HTMLSelectElement;
const exportIcsBtn = document.getElementById('export-ics-btn') as HTMLButtonElement;
const openOptionsBtn = document.getElementById('open-options-btn') as HTMLButtonElement;
const openElmsBtn = document.getElementById('open-elms-btn') as HTMLAnchorElement;
const cacheStatusEl = document.getElementById('cache-status') as HTMLSpanElement;
const summaryCountEl = document.getElementById('summary-count') as HTMLSpanElement;
const siteEnableBarEl = document.getElementById('site-enable-bar') as HTMLDivElement;
const siteEnableTextEl = document.getElementById('site-enable-text') as HTMLSpanElement;
const siteEnableBtn = document.getElementById('site-enable-btn') as HTMLButtonElement;

let allItems: AssignmentItem[] = [];
let localDoneMap: LocalDoneMap = {};
let hiddenTerms: string[] = [];

function renderList(): void {
  const query = searchEl.value.trim().toLowerCase();
  const now = Date.now();

  const filtered = allItems.filter((item) => {
    const courseLower = item.courseName.toLowerCase();
    if (hiddenTerms.some((term) => courseLower.includes(term))) return false;
    if (query) {
      const hay = `${item.title} ${item.courseName}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  summaryCountEl.textContent = `${filtered.length}件`;
  listEl.innerHTML = '';

  if (filtered.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent =
      allItems.length === 0
        ? 'まだ課題データがありません。Moodle / LMS を開いて右上の「このサイトを有効化」を押すと自動で同期されます。'
        : '検索条件に一致する課題がありません。';
    listEl.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const isDone = item.status === 'submitted' || Boolean(localDoneMap[item.id]);
    const cd = computeCountdown(item.dueAt, now);

    const li = document.createElement('li');
    li.className = `item urgency-${cd.urgency}${isDone ? ' is-done' : ''}`;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = isDone;
    checkbox.title = 'ローカル完了チェック（LMS側には送信されません）';
    checkbox.addEventListener('change', async () => {
      localDoneMap = await toggleLocalDone(item.id, checkbox.checked);
      chrome.runtime?.sendMessage?.({ type: 'ELMS_HELPER_CACHE_UPDATED' }).catch(() => {});
      renderList();
    });
    li.appendChild(checkbox);

    const main = document.createElement('div');
    const link = document.createElement('a');
    link.className = 'item-title';
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = item.title;
    main.appendChild(link);

    const meta = document.createElement('div');
    meta.className = 'item-meta';
    meta.textContent = `${item.courseName} / ${formatCompactDueDate(item.dueAt)}`;
    main.appendChild(meta);
    li.appendChild(main);

    const right = document.createElement('div');
    right.className = 'item-right';

    const badge = document.createElement('span');
    badge.className = isDone ? 'badge badge-done' : `badge badge-${cd.urgency}`;
    badge.textContent = isDone ? '完了済' : cd.label;
    right.appendChild(badge);

    const cal = document.createElement('a');
    cal.className = 'mini-link';
    cal.href = buildGoogleCalendarUrl(item);
    cal.target = '_blank';
    cal.rel = 'noopener noreferrer';
    cal.textContent = 'Googleカレンダー';
    right.appendChild(cal);

    li.appendChild(right);
    listEl.appendChild(li);
  }
}

async function setupActiveTabActivation(customDomains: string[]): Promise<void> {
  try {
    if (!chrome.tabs?.query) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const rawUrl = tab?.url;
    if (!rawUrl || !rawUrl.startsWith('https://')) return;

    const origin = normalizeMoodleOrigin(rawUrl);
    if (!origin) return;
    if (customDomains.includes(origin)) return;

    const hostname = new URL(origin).hostname;
    siteEnableTextEl.textContent = `${hostname} で有効化できます`;
    siteEnableBarEl.classList.remove('hidden');

    siteEnableBtn.addEventListener('click', async () => {
      const granted = await chrome.permissions.request({
        origins: [originToMatchPattern(origin)],
      });
      if (!granted) return;

      const latest = await getSettings();
      const nextDomains = latest.customDomains.includes(origin)
        ? latest.customDomains
        : [...latest.customDomains, origin];
      await saveSettings({ customDomains: nextDomains });
      await chrome.runtime.sendMessage({ type: 'ELMS_HELPER_SYNC_DOMAINS' }).catch(() => {});

      siteEnableBarEl.classList.add('hidden');
      if (tab.id !== undefined) {
        await chrome.tabs.reload(tab.id);
      }
    });
  } catch {
    // Fail-open
  }
}

async function initPopup(): Promise<void> {
  const [settings, cache, localDone] = await Promise.all([
    getSettings(),
    getDeadlineCache(),
    getLocalDoneMap(),
  ]);

  darkSelectEl.value = settings.darkMode;
  applyUiTheme(settings.darkMode);
  hiddenTerms = settings.hiddenCourses.map((c) => c.trim().toLowerCase()).filter(Boolean);
  localDoneMap = localDone;

  const portalOrigin = cache?.lastOrigin || settings.customDomains[0] || '';
  if (portalOrigin) {
    openElmsBtn.href = `${portalOrigin}/my/`;
    openElmsBtn.classList.remove('hidden');
  } else {
    openElmsBtn.classList.add('hidden');
  }

  if (cache) {
    allItems = [...cache.items].sort((a, b) => a.dueAt - b.dueAt);
    cacheStatusEl.textContent = `最終同期: ${formatCompactDueDate(cache.updatedAt)}`;
  } else {
    allItems = [];
    cacheStatusEl.textContent = '未同期（LMSを開いてください）';
  }

  renderList();
  void setupActiveTabActivation(settings.customDomains);

  searchEl.addEventListener('input', renderList);

  darkSelectEl.addEventListener('change', async () => {
    const mode = darkSelectEl.value as DarkModeSetting;
    applyUiTheme(mode);
    await saveSettings({ darkMode: mode });
  });

  openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  exportIcsBtn.addEventListener('click', () => {
    if (allItems.length === 0) return;
    const ics = buildIcsContent(allItems);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'moodle-deadlines.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

void initPopup();
