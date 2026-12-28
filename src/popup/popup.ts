import {
  buildCalendarAddUrl,
  buildIcsContent,
  buildMarkdownChecklist,
} from '../shared/calendar';
import { computeCountdown } from '../shared/countdown';
import { getCourseColor } from '../shared/courseColor';
import { formatCompactDueDate } from '../shared/dateParser';
import { normalizeMoodleOrigin, originToMatchPattern } from '../shared/domainUtils';
import { buildMonthGrid } from '../shared/miniCalendar';
import {
  getDeadlineCache,
  getItemMetaMap,
  getLocalDoneMap,
  getSettings,
  saveSettings,
  toggleLocalDone,
  updateItemMeta,
} from '../shared/storage';
import { applyUiTheme } from '../shared/theme';
import type {
  AssignmentItem,
  CalendarProvider,
  DarkModeSetting,
  ItemMetaMap,
  ItemPriority,
  LocalDoneMap,
} from '../shared/types';

const listEl = document.getElementById('deadline-list') as HTMLUListElement;
const searchEl = document.getElementById('search-input') as HTMLInputElement;
const periodSelectEl = document.getElementById('period-select') as HTMLSelectElement;
const darkSelectEl = document.getElementById('dark-mode-select') as HTMLSelectElement;
const hideDoneCheckEl = document.getElementById('hide-done-check') as HTMLInputElement;
const exportIcsBtn = document.getElementById('export-ics-btn') as HTMLButtonElement;
const exportUnsubIcsBtn = document.getElementById('export-unsub-ics-btn') as HTMLButtonElement;
const copyMdBtn = document.getElementById('copy-md-btn') as HTMLButtonElement;
const toggleCalPanelBtn = document.getElementById('toggle-cal-panel-btn') as HTMLButtonElement;
const quickCalPanelEl = document.getElementById('quick-cal-panel') as HTMLDivElement;
const openMoodleExportBtn = document.getElementById('open-moodle-export-btn') as HTMLAnchorElement;
const openOptionsBtn = document.getElementById('open-options-btn') as HTMLButtonElement;
const openElmsBtn = document.getElementById('open-elms-btn') as HTMLAnchorElement;
const cacheStatusEl = document.getElementById('cache-status') as HTMLSpanElement;
const summaryCountEl = document.getElementById('summary-count') as HTMLSpanElement;
const siteEnableBarEl = document.getElementById('site-enable-bar') as HTMLDivElement;
const siteEnableTextEl = document.getElementById('site-enable-text') as HTMLSpanElement;
const siteEnableBtn = document.getElementById('site-enable-btn') as HTMLButtonElement;

const tabListBtn = document.getElementById('tab-list-btn') as HTMLButtonElement;
const tabCalBtn = document.getElementById('tab-cal-btn') as HTMLButtonElement;
const calendarWrapEl = document.getElementById('calendar-wrap') as HTMLDivElement;
const calPrevBtn = document.getElementById('cal-prev-btn') as HTMLButtonElement;
const calNextBtn = document.getElementById('cal-next-btn') as HTMLButtonElement;
const calMonthTitleEl = document.getElementById('cal-month-title') as HTMLSpanElement;
const calGridEl = document.getElementById('cal-grid') as HTMLDivElement;

let allItems: AssignmentItem[] = [];
let localDoneMap: LocalDoneMap = {};
let itemMetaMap: ItemMetaMap = {};
let hiddenTerms: string[] = [];
let calendarProvider: CalendarProvider = 'google';
let icsIncludeAlarms = true;
let notifyLeadHours: number[] = [24, 6];

let activeView: 'list' | 'calendar' = 'list';
const nowDate = new Date();
let calYear = nowDate.getFullYear();
let calMonth = nowDate.getMonth();
let selectedDateKey: string | null = null;
let editingNoteId: string | null = null;

function cyclePriority(p?: ItemPriority): ItemPriority {
  if (p === 'high') return 'low';
  if (p === 'low') return 'normal';
  return 'high';
}

function priorityLabel(p?: ItemPriority): string {
  if (p === 'high') return '優先:高';
  if (p === 'low') return '優先:低';
  return '優先';
}

function getFilteredItems(): AssignmentItem[] {
  const query = searchEl.value.trim().toLowerCase();
  const periodVal = periodSelectEl.value;
  const hideDone = hideDoneCheckEl.checked;
  const now = Date.now();

  return allItems.filter((item) => {
    const courseLower = item.courseName.toLowerCase();
    if (hiddenTerms.some((term) => courseLower.includes(term))) return false;
    const isDone = item.status === 'submitted' || Boolean(localDoneMap[item.id]);
    if (hideDone && isDone) return false;
    if (periodVal !== 'all') {
      const limitMs = Number(periodVal) * 60 * 60 * 1000;
      const diff = item.dueAt - now;
      if (diff > limitMs || diff < -24 * 60 * 60 * 1000) return false;
    }
    if (query) {
      const note = itemMetaMap[item.id]?.note ?? '';
      const hay = `${item.title} ${item.courseName} ${note}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

function downloadIcs(items: AssignmentItem[], filename: string): void {
  if (items.length === 0) return;
  const ics = buildIcsContent(items, {
    alarmHours: icsIncludeAlarms ? notifyLeadHours : [],
    itemMeta: itemMetaMap,
  });
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderCalendar(items: AssignmentItem[]): void {
  calMonthTitleEl.textContent = `${calYear}年 ${calMonth + 1}月`;
  calGridEl.innerHTML = '';

  const dows = ['日', '月', '火', '水', '木', '金', '土'];
  for (const dow of dows) {
    const el = document.createElement('div');
    el.className = 'cal-dow';
    el.textContent = dow;
    calGridEl.appendChild(el);
  }

  const cells = buildMonthGrid(calYear, calMonth, items);
  for (const cell of cells) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cal-cell';
    if (!cell.inCurrentMonth) btn.classList.add('other-month');
    if (cell.isToday) btn.classList.add('today');
    if (selectedDateKey === cell.dateKey) btn.classList.add('selected');

    const daySpan = document.createElement('span');
    daySpan.textContent = String(cell.day);
    btn.appendChild(daySpan);

    if (cell.items.length > 0) {
      const dots = document.createElement('div');
      dots.className = 'cal-dots';
      const now = Date.now();
      for (const item of cell.items.slice(0, 4)) {
        const dot = document.createElement('span');
        dot.className = 'cal-dot';
        const isDone = item.status === 'submitted' || Boolean(localDoneMap[item.id]);
        if (isDone) {
          dot.style.background = '#16a34a';
        } else {
          const urg = computeCountdown(item.dueAt, now).urgency;
          dot.style.background =
            urg === 'urgent' ? '#e11d48' : urg === 'warning' ? '#d97706' : getCourseColor(item.courseName);
        }
        dots.appendChild(dot);
      }
      btn.appendChild(dots);
    }

    btn.addEventListener('click', () => {
      selectedDateKey = selectedDateKey === cell.dateKey ? null : cell.dateKey;
      render();
    });
    calGridEl.appendChild(btn);
  }
}

function render(): void {
  const filtered = getFilteredItems();
  const now = Date.now();

  if (activeView === 'calendar') {
    calendarWrapEl.classList.remove('hidden');
    tabCalBtn.classList.add('active');
    tabListBtn.classList.remove('active');
    renderCalendar(filtered);
  } else {
    calendarWrapEl.classList.add('hidden');
    tabListBtn.classList.add('active');
    tabCalBtn.classList.remove('active');
  }

  let displayItems = filtered;
  if (activeView === 'calendar' && selectedDateKey) {
    const daySet = new Set(
      buildMonthGrid(calYear, calMonth, filtered)
        .find((c) => c.dateKey === selectedDateKey)
        ?.items.map((i) => i.id) ?? []
    );
    displayItems = filtered.filter((i) => daySet.has(i.id));
  }

  summaryCountEl.textContent = `${displayItems.length}件`;
  listEl.innerHTML = '';

  if (displayItems.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent =
      allItems.length === 0
        ? 'まだ課題データがありません。Moodle / LMS を開いて右上の「このサイトを有効化」を押すと自動で同期されます。'
        : activeView === 'calendar' && selectedDateKey
          ? `${selectedDateKey} の締切課題はありません。`
          : '条件に一致する課題がありません。';
    listEl.appendChild(empty);
    return;
  }

  const calLabel = calendarProvider === 'outlook' ? 'Outlook' : 'Googleカレンダー';

  for (const item of displayItems) {
    const isDone = item.status === 'submitted' || Boolean(localDoneMap[item.id]);
    const cd = computeCountdown(item.dueAt, now);
    const meta = itemMetaMap[item.id] ?? {};

    const li = document.createElement('li');
    li.className = `item urgency-${cd.urgency}${isDone ? ' is-done' : ''}`;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = isDone;
    checkbox.title = 'ローカル完了チェック（LMS側には送信されません）';
    checkbox.addEventListener('change', async () => {
      localDoneMap = await toggleLocalDone(item.id, checkbox.checked);
      chrome.runtime?.sendMessage?.({ type: 'ELMS_HELPER_CACHE_UPDATED' }).catch(() => {});
      render();
    });
    li.appendChild(checkbox);

    const main = document.createElement('div');
    const titleRow = document.createElement('div');
    titleRow.className = 'item-title-row';

    const link = document.createElement('a');
    link.className = 'item-title';
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = item.title;
    titleRow.appendChild(link);

    const prioBtn = document.createElement('button');
    prioBtn.type = 'button';
    prioBtn.className = `priority-btn${meta.priority === 'high' ? ' high' : meta.priority === 'low' ? ' low' : ''}`;
    prioBtn.textContent = priorityLabel(meta.priority);
    prioBtn.addEventListener('click', async () => {
      itemMetaMap = await updateItemMeta(item.id, { priority: cyclePriority(meta.priority) });
      render();
    });
    titleRow.appendChild(prioBtn);

    main.appendChild(titleRow);

    const metaRow = document.createElement('div');
    metaRow.className = 'item-meta';
    const dot = document.createElement('span');
    dot.className = 'course-dot';
    dot.style.background = getCourseColor(item.courseName);
    metaRow.appendChild(dot);
    metaRow.appendChild(
      document.createTextNode(`${item.courseName} / ${formatCompactDueDate(item.dueAt)}`)
    );
    main.appendChild(metaRow);

    const noteRow = document.createElement('div');
    noteRow.className = 'item-note-row';
    if (meta.note && editingNoteId !== item.id) {
      const noteSpan = document.createElement('span');
      noteSpan.className = 'item-note-text';
      noteSpan.textContent = meta.note;
      noteRow.appendChild(noteSpan);
    }
    if (meta.calendarAddedAt) {
      const addedTag = document.createElement('span');
      addedTag.className = 'cal-added-tag';
      addedTag.textContent = '追加済';
      noteRow.appendChild(addedTag);
    }
    const editNoteBtn = document.createElement('button');
    editNoteBtn.type = 'button';
    editNoteBtn.className = 'mini-link';
    editNoteBtn.textContent = meta.note ? 'メモ編集' : 'メモ追加';
    editNoteBtn.addEventListener('click', () => {
      editingNoteId = editingNoteId === item.id ? null : item.id;
      render();
    });
    noteRow.appendChild(editNoteBtn);
    main.appendChild(noteRow);

    if (editingNoteId === item.id) {
      const noteInput = document.createElement('input');
      noteInput.type = 'text';
      noteInput.className = 'item-note-input';
      noteInput.placeholder = 'メモを入力して Enter で保存';
      noteInput.value = meta.note ?? '';
      noteInput.addEventListener('keydown', async (e) => {
        if (e.key === 'Enter') {
          itemMetaMap = await updateItemMeta(item.id, { note: noteInput.value.trim() });
          editingNoteId = null;
          render();
        } else if (e.key === 'Escape') {
          editingNoteId = null;
          render();
        }
      });
      noteInput.addEventListener('blur', async () => {
        itemMetaMap = await updateItemMeta(item.id, { note: noteInput.value.trim() });
        editingNoteId = null;
        render();
      });
      main.appendChild(noteInput);
      setTimeout(() => noteInput.focus(), 0);
    }

    li.appendChild(main);

    const right = document.createElement('div');
    right.className = 'item-right';

    const badge = document.createElement('span');
    badge.className = isDone ? 'badge badge-done' : `badge badge-${cd.urgency}`;
    badge.textContent = isDone ? '完了済' : cd.label;
    right.appendChild(badge);

    const cal = document.createElement('a');
    cal.className = 'mini-link';
    cal.href = buildCalendarAddUrl(item, calendarProvider, meta.note);
    cal.target = '_blank';
    cal.rel = 'noopener noreferrer';
    cal.textContent = calLabel;
    cal.addEventListener('click', () => {
      void updateItemMeta(item.id, { calendarAddedAt: Date.now() }).then((next) => {
        itemMetaMap = next;
      });
    });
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
  const [settings, cache, localDone, metaMap] = await Promise.all([
    getSettings(),
    getDeadlineCache(),
    getLocalDoneMap(),
    getItemMetaMap(),
  ]);

  darkSelectEl.value = settings.darkMode;
  applyUiTheme(settings.darkMode);
  hiddenTerms = settings.hiddenCourses.map((c) => c.trim().toLowerCase()).filter(Boolean);
  localDoneMap = localDone;
  itemMetaMap = metaMap;
  calendarProvider = settings.calendarProvider;
  icsIncludeAlarms = settings.icsIncludeAlarms;
  notifyLeadHours = settings.notifyLeadHours;

  const portalOrigin = cache?.lastOrigin || settings.customDomains[0] || '';
  if (portalOrigin) {
    openElmsBtn.href = `${portalOrigin}/my/`;
    openElmsBtn.classList.remove('hidden');
    openMoodleExportBtn.href = `${portalOrigin}/calendar/export.php`;
    openMoodleExportBtn.classList.remove('hidden');
  } else {
    openElmsBtn.classList.add('hidden');
    openMoodleExportBtn.classList.add('hidden');
  }

  if (cache) {
    allItems = [...cache.items].sort((a, b) => a.dueAt - b.dueAt);
    cacheStatusEl.textContent = `最終同期: ${formatCompactDueDate(cache.updatedAt)}`;
  } else {
    allItems = [];
    cacheStatusEl.textContent = '未同期（LMSを開いてください）';
  }

  render();
  void setupActiveTabActivation(settings.customDomains);

  tabListBtn.addEventListener('click', () => {
    activeView = 'list';
    selectedDateKey = null;
    render();
  });

  tabCalBtn.addEventListener('click', () => {
    activeView = 'calendar';
    render();
  });

  calPrevBtn.addEventListener('click', () => {
    if (calMonth === 0) {
      calYear--;
      calMonth = 11;
    } else {
      calMonth--;
    }
    selectedDateKey = null;
    render();
  });

  calNextBtn.addEventListener('click', () => {
    if (calMonth === 11) {
      calYear++;
      calMonth = 0;
    } else {
      calMonth++;
    }
    selectedDateKey = null;
    render();
  });

  toggleCalPanelBtn.addEventListener('click', () => {
    quickCalPanelEl.classList.toggle('hidden');
    toggleCalPanelBtn.classList.toggle('active');
  });

  searchEl.addEventListener('input', render);
  periodSelectEl.addEventListener('change', render);
  hideDoneCheckEl.addEventListener('change', render);

  darkSelectEl.addEventListener('change', async () => {
    const mode = darkSelectEl.value as DarkModeSetting;
    applyUiTheme(mode);
    await saveSettings({ darkMode: mode });
  });

  openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  exportIcsBtn.addEventListener('click', () => {
    downloadIcs(getFilteredItems(), 'moodle-deadlines.ics');
  });

  exportUnsubIcsBtn.addEventListener('click', () => {
    const unsub = allItems.filter(
      (i) => i.status !== 'submitted' && !localDoneMap[i.id]
    );
    downloadIcs(unsub, 'moodle-deadlines-unsubmitted.ics');
  });

  copyMdBtn.addEventListener('click', async () => {
    const md = buildMarkdownChecklist(getFilteredItems(), localDoneMap, itemMetaMap);
    if (!md) return;
    try {
      await navigator.clipboard.writeText(md);
      const prev = copyMdBtn.textContent;
      copyMdBtn.textContent = '済';
      setTimeout(() => {
        copyMdBtn.textContent = prev;
      }, 1200);
    } catch {
      // ignore clipboard denial
    }
  });
}

void initPopup();
