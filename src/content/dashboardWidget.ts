import {
  buildCalendarAddUrl,
  buildIcsContent,
  buildMarkdownChecklist,
} from '../shared/calendar';
import { computeCountdown } from '../shared/countdown';
import { getCourseColor } from '../shared/courseColor';
import { formatCompactDueDate } from '../shared/dateParser';
import { buildMonthGrid } from '../shared/miniCalendar';
import { saveSettings, toggleLocalDone, updateItemMeta } from '../shared/storage';
import type {
  AssignmentItem,
  ExtensionSettings,
  ItemMetaMap,
  ItemPriority,
  LocalDoneMap,
  SortMode,
} from '../shared/types';

const HOST_ID = 'elms-helper-dashboard-host';

const WIDGET_STYLES = `
:host {
  all: initial;
  display: block;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif;
  margin: 0 0 20px 0;
  color: #1e293b;
  color-scheme: light;
  accent-color: #0e7490;
}
:host([data-theme="dark"]) {
  color: #e2e8f0;
  color-scheme: dark;
  accent-color: #38bdf8;
}
*, *::before, *::after {
  box-sizing: border-box;
}
.card {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
  overflow: hidden;
}
:host([data-theme="dark"]) .card {
  background: #1e293b;
  border-color: #334155;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  background: linear-gradient(135deg, #0e7490 0%, #0f766e 100%);
  color: #ffffff;
  flex-wrap: wrap;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.title {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.01em;
  margin: 0;
}
.stat-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}
.stat-pill.urgent { background: #e11d48; }
.stat-pill.warning { background: #d97706; }
.header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.btn-header {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 6px;
  padding: 4px 9px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
}
.btn-header:hover { background: rgba(255, 255, 255, 0.28); }
.btn-header.active {
  background: #ffffff;
  color: #0f766e;
  border-color: #ffffff;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}
:host([data-theme="dark"]) .controls {
  background: #0f172a;
  border-bottom-color: #334155;
}
.input, .select {
  font-family: inherit;
  font-size: 12px;
  padding: 5px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #ffffff;
  color: #0f172a;
}
:host([data-theme="dark"]) .input,
:host([data-theme="dark"]) .select {
  background: #1e293b;
  border-color: #475569;
  color: #f1f5f9;
}
.input { min-width: 150px; flex: 1 1 150px; }
.check-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}
.cal-wrap {
  padding: 12px 16px;
  border-bottom: 1px solid #e2e8f0;
  background: #ffffff;
}
:host([data-theme="dark"]) .cal-wrap {
  background: #1e293b;
  border-bottom-color: #334155;
}
.cal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-weight: 700;
  font-size: 13.5px;
}
.cal-nav-btn {
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #0f172a;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}
:host([data-theme="dark"]) .cal-nav-btn {
  background: #0f172a;
  border-color: #475569;
  color: #e2e8f0;
}
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}
.cal-dow {
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
  padding: 2px 0;
}
:host([data-theme="dark"]) .cal-dow { color: #94a3b8; }
.cal-cell {
  min-height: 44px;
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: #f8fafc;
  color: #0f172a;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
}
:host([data-theme="dark"]) .cal-cell {
  background: #0f172a;
  color: #e2e8f0;
}
.cal-cell.other-month { opacity: 0.4; }
.cal-cell.today { border-color: #0e7490; font-weight: 700; }
:host([data-theme="dark"]) .cal-cell.today { border-color: #38bdf8; }
.cal-cell.selected { background: #0e7490; color: #ffffff; }
.cal-dots { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; }
.cal-dot { width: 7px; height: 7px; border-radius: 50%; }
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 420px;
  overflow-y: auto;
}
.item {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid #e2e8f0;
  border-left: 4px solid transparent;
}
:host([data-theme="dark"]) .item { border-bottom-color: #334155; }
.item:last-child { border-bottom: none; }
.item.urgency-urgent { border-left-color: #e11d48; }
.item.urgency-warning { border-left-color: #d97706; }
.item.urgency-overdue { border-left-color: #475569; }
.item.urgency-normal { border-left-color: #0d9488; }
.item.is-done { opacity: 0.55; border-left-color: #16a34a; }
.item-main { min-width: 0; }
.item-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.item-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #0f172a;
  text-decoration: none;
  word-break: break-word;
}
:host([data-theme="dark"]) .item-title { color: #f8fafc; }
.item-title:hover { text-decoration: underline; color: #0e7490; }
:host([data-theme="dark"]) .item-title:hover { color: #38bdf8; }
.item.is-done .item-title { text-decoration: line-through; }
.course-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.item-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  font-size: 11.5px;
  color: #64748b;
}
:host([data-theme="dark"]) .item-meta { color: #94a3b8; }
.prio-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  background: #ffe4e6;
  color: #be123c;
}
:host([data-theme="dark"]) .prio-tag { background: #881337; color: #fecdd3; }
.added-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 4px;
  background: #dcfce7;
  color: #15803d;
}
:host([data-theme="dark"]) .added-tag { background: #14532d; color: #bbf7d0; }
.item-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.badge {
  display: inline-block;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}
.badge-urgent { background: #ffe4e6; color: #be123c; }
.badge-warning { background: #fef3c7; color: #b45309; }
.badge-overdue { background: #334155; color: #f8fafc; }
.badge-normal { background: #ccfbf1; color: #0f766e; }
.badge-done { background: #dcfce7; color: #15803d; }
:host([data-theme="dark"]) .badge-urgent { background: #881337; color: #fecdd3; }
:host([data-theme="dark"]) .badge-warning { background: #78350f; color: #fde68a; }
:host([data-theme="dark"]) .badge-overdue { background: #475569; color: #f8fafc; }
:host([data-theme="dark"]) .badge-normal { background: #134e4a; color: #99f6e4; }
:host([data-theme="dark"]) .badge-done { background: #14532d; color: #bbf7d0; }
.cal-link {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  text-decoration: none;
  border: 1px solid #cbd5e1;
  color: #334155;
  background: #ffffff;
  white-space: nowrap;
}
.cal-link:hover { background: #f1f5f9; border-color: #94a3b8; }
:host([data-theme="dark"]) .cal-link {
  background: #0f172a;
  border-color: #475569;
  color: #e2e8f0;
}
:host([data-theme="dark"]) .cal-link:hover { background: #334155; }
.empty { padding: 20px 16px; text-align: center; font-size: 13px; color: #64748b; }
:host([data-theme="dark"]) .empty { color: #94a3b8; }
.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 7px 16px;
  font-size: 11px;
  color: #64748b;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  flex-wrap: wrap;
}
:host([data-theme="dark"]) .footer {
  background: #0f172a;
  border-top-color: #334155;
  color: #94a3b8;
}
.hidden { display: none !important; }
`;

export function isDashboardLikePage(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/index.php' ||
    pathname.startsWith('/my/') ||
    pathname === '/my' ||
    pathname.startsWith('/calendar/')
  );
}

function findMountTarget(doc: Document): Element | null {
  return (
    doc.querySelector('#region-main-box #region-main .card-body') ||
    doc.querySelector('#region-main') ||
    doc.querySelector('[role="main"]') ||
    doc.querySelector('#page-content') ||
    doc.body
  );
}

function priorityRank(p?: ItemPriority): number {
  if (p === 'high') return 3;
  if (p === 'low') return 1;
  return 2;
}

export interface DashboardWidgetParams {
  items: AssignmentItem[];
  settings: ExtensionSettings;
  localDone: LocalDoneMap;
  itemMeta: ItemMetaMap;
  sourceLabel: string;
}

export function mountDashboardWidget(doc: Document, params: DashboardWidgetParams): void {
  const mountTarget = findMountTarget(doc);
  if (!mountTarget) return;

  let host = doc.getElementById(HOST_ID);
  if (!host) {
    host = doc.createElement('div');
    host.id = HOST_ID;
    mountTarget.insertBefore(host, mountTarget.firstChild);
  }

  const isDark = doc.documentElement.classList.contains('elms-helper-dark');
  host.setAttribute('data-theme', isDark ? 'dark' : 'light');

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });

  let localDoneState: LocalDoneMap = { ...params.localDone };
  let itemMetaState: ItemMetaMap = { ...params.itemMeta };
  let searchQuery = '';
  let selectedCourse = 'ALL';
  let sortMode: SortMode = 'due-asc';
  let hideDone = false;
  let collapsed = params.settings.widgetCollapsed;
  let viewMode: 'list' | 'calendar' = 'list';

  const nowDate = new Date();
  let calYear = nowDate.getFullYear();
  let calMonth = nowDate.getMonth();
  let selectedDateKey: string | null = null;

  const hiddenCourseTerms = params.settings.hiddenCourses
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);

  const visibleBaseItems = params.items.filter((item) => {
    const courseLower = item.courseName.toLowerCase();
    return !hiddenCourseTerms.some((term) => courseLower.includes(term));
  });

  const courseNames = Array.from(new Set(visibleBaseItems.map((i) => i.courseName))).sort((a, b) =>
    a.localeCompare(b, 'ja')
  );

  const calProvider = params.settings.calendarProvider;
  const calBtnLabel = calProvider === 'outlook' ? 'Outlook' : 'Googleカレンダー';
  const moodleExportUrl = `${window.location.origin}/calendar/export.php`;

  function render(): void {
    const now = Date.now();
    let urgentCount = 0;
    let warningCount = 0;

    for (const item of visibleBaseItems) {
      const done = item.status === 'submitted' || Boolean(localDoneState[item.id]);
      if (done) continue;
      const cd = computeCountdown(item.dueAt, now);
      if (cd.urgency === 'urgent') urgentCount++;
      else if (cd.urgency === 'warning') warningCount++;
    }

    const filtered = visibleBaseItems.filter((item) => {
      const done = item.status === 'submitted' || Boolean(localDoneState[item.id]);
      if (hideDone && done) return false;
      if (selectedCourse !== 'ALL' && item.courseName !== selectedCourse) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const note = itemMetaState[item.id]?.note ?? '';
        const hay = `${item.title} ${item.courseName} ${note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortMode === 'due-asc') return a.dueAt - b.dueAt;
      if (sortMode === 'due-desc') return b.dueAt - a.dueAt;
      if (sortMode === 'priority-desc') {
        const pr =
          priorityRank(itemMetaState[b.id]?.priority) -
          priorityRank(itemMetaState[a.id]?.priority);
        return pr !== 0 ? pr : a.dueAt - b.dueAt;
      }
      const c = a.courseName.localeCompare(b.courseName, 'ja');
      return c !== 0 ? c : a.dueAt - b.dueAt;
    });

    shadow.innerHTML = '';

    const styleEl = doc.createElement('style');
    styleEl.textContent = WIDGET_STYLES;
    shadow.appendChild(styleEl);

    const card = doc.createElement('section');
    card.className = 'card';

    // Header
    const header = doc.createElement('div');
    header.className = 'header';

    const headerLeft = doc.createElement('div');
    headerLeft.className = 'header-left';

    const titleEl = doc.createElement('h2');
    titleEl.className = 'title';
    titleEl.textContent = 'Moodle / ELMS 締切ダッシュボード';
    headerLeft.appendChild(titleEl);

    const totalPill = doc.createElement('span');
    totalPill.className = 'stat-pill';
    totalPill.textContent = `全${visibleBaseItems.length}件`;
    headerLeft.appendChild(totalPill);

    if (urgentCount > 0) {
      const p = doc.createElement('span');
      p.className = 'stat-pill urgent';
      p.textContent = `24h以内 ${urgentCount}件`;
      headerLeft.appendChild(p);
    }
    if (warningCount > 0) {
      const p = doc.createElement('span');
      p.className = 'stat-pill warning';
      p.textContent = `72h以内 ${warningCount}件`;
      headerLeft.appendChild(p);
    }

    const headerActions = doc.createElement('div');
    headerActions.className = 'header-actions';

    const listTabBtn = doc.createElement('button');
    listTabBtn.type = 'button';
    listTabBtn.className = `btn-header${viewMode === 'list' ? ' active' : ''}`;
    listTabBtn.textContent = 'リスト';
    listTabBtn.addEventListener('click', () => {
      viewMode = 'list';
      selectedDateKey = null;
      render();
    });
    headerActions.appendChild(listTabBtn);

    const calTabBtn = doc.createElement('button');
    calTabBtn.type = 'button';
    calTabBtn.className = `btn-header${viewMode === 'calendar' ? ' active' : ''}`;
    calTabBtn.textContent = 'カレンダー';
    calTabBtn.addEventListener('click', () => {
      viewMode = 'calendar';
      render();
    });
    headerActions.appendChild(calTabBtn);

    const mdBtn = doc.createElement('button');
    mdBtn.type = 'button';
    mdBtn.className = 'btn-header';
    mdBtn.textContent = 'MDコピー';
    mdBtn.addEventListener('click', async () => {
      const md = buildMarkdownChecklist(filtered, localDoneState, itemMetaState);
      if (!md) return;
      try {
        await navigator.clipboard.writeText(md);
        mdBtn.textContent = 'コピー済';
        setTimeout(() => {
          mdBtn.textContent = 'MDコピー';
        }, 1200);
      } catch {
        // ignore
      }
    });
    headerActions.appendChild(mdBtn);

    const icsBtn = doc.createElement('button');
    icsBtn.type = 'button';
    icsBtn.className = 'btn-header';
    icsBtn.textContent = '.ics 書き出し';
    icsBtn.addEventListener('click', () => {
      const ics = buildIcsContent(filtered, {
        alarmHours: params.settings.icsIncludeAlarms ? params.settings.notifyLeadHours : [],
        itemMeta: itemMetaState,
      });
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.href = url;
      a.download = 'moodle-deadlines.ics';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    headerActions.appendChild(icsBtn);

    const subscribeLink = doc.createElement('a');
    subscribeLink.className = 'btn-header';
    subscribeLink.href = moodleExportUrl;
    subscribeLink.textContent = 'iCal購読設定';
    headerActions.appendChild(subscribeLink);

    const toggleBtn = doc.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn-header';
    toggleBtn.textContent = collapsed ? '展開' : '折りたたむ';
    toggleBtn.addEventListener('click', () => {
      collapsed = !collapsed;
      void saveSettings({ widgetCollapsed: collapsed });
      render();
    });
    headerActions.appendChild(toggleBtn);

    header.appendChild(headerLeft);
    header.appendChild(headerActions);
    card.appendChild(header);

    const bodyWrap = doc.createElement('div');
    if (collapsed) bodyWrap.className = 'hidden';

    // Controls bar
    const controls = doc.createElement('div');
    controls.className = 'controls';

    const searchInput = doc.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'input';
    searchInput.placeholder = '課題名・科目名・メモで絞り込み';
    searchInput.value = searchQuery;
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      render();
    });
    controls.appendChild(searchInput);

    const courseSelect = doc.createElement('select');
    courseSelect.className = 'select';
    const allOpt = doc.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'すべての科目';
    courseSelect.appendChild(allOpt);
    for (const c of courseNames) {
      const opt = doc.createElement('option');
      opt.value = c;
      opt.textContent = c;
      if (c === selectedCourse) opt.selected = true;
      courseSelect.appendChild(opt);
    }
    courseSelect.addEventListener('change', () => {
      selectedCourse = courseSelect.value;
      render();
    });
    controls.appendChild(courseSelect);

    const sortSelect = doc.createElement('select');
    sortSelect.className = 'select';
    const sortOptions: [SortMode, string][] = [
      ['due-asc', '締切が近い順'],
      ['due-desc', '締切が遠い順'],
      ['priority-desc', '優先度順'],
      ['course-asc', '科目名順'],
    ];
    for (const [val, lbl] of sortOptions) {
      const opt = doc.createElement('option');
      opt.value = val;
      opt.textContent = lbl;
      if (val === sortMode) opt.selected = true;
      sortSelect.appendChild(opt);
    }
    sortSelect.addEventListener('change', () => {
      sortMode = sortSelect.value as SortMode;
      render();
    });
    controls.appendChild(sortSelect);

    const hideDoneLabel = doc.createElement('label');
    hideDoneLabel.className = 'check-label';
    const hideDoneInput = doc.createElement('input');
    hideDoneInput.type = 'checkbox';
    hideDoneInput.checked = hideDone;
    hideDoneInput.addEventListener('change', () => {
      hideDone = hideDoneInput.checked;
      render();
    });
    hideDoneLabel.appendChild(hideDoneInput);
    hideDoneLabel.appendChild(doc.createTextNode('未完了のみ'));
    controls.appendChild(hideDoneLabel);

    bodyWrap.appendChild(controls);

    // Optional Mini Calendar View
    let displayItems = filtered;
    if (viewMode === 'calendar') {
      const calWrap = doc.createElement('div');
      calWrap.className = 'cal-wrap';

      const calHead = doc.createElement('div');
      calHead.className = 'cal-head';

      const prevBtn = doc.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'cal-nav-btn';
      prevBtn.textContent = '前月';
      prevBtn.addEventListener('click', () => {
        if (calMonth === 0) {
          calYear--;
          calMonth = 11;
        } else {
          calMonth--;
        }
        selectedDateKey = null;
        render();
      });

      const titleSpan = doc.createElement('span');
      titleSpan.textContent = `${calYear}年 ${calMonth + 1}月`;

      const nextBtn = doc.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'cal-nav-btn';
      nextBtn.textContent = '次月';
      nextBtn.addEventListener('click', () => {
        if (calMonth === 11) {
          calYear++;
          calMonth = 0;
        } else {
          calMonth++;
        }
        selectedDateKey = null;
        render();
      });

      calHead.appendChild(prevBtn);
      calHead.appendChild(titleSpan);
      calHead.appendChild(nextBtn);
      calWrap.appendChild(calHead);

      const grid = doc.createElement('div');
      grid.className = 'cal-grid';
      for (const dow of ['日', '月', '火', '水', '木', '金', '土']) {
        const dEl = doc.createElement('div');
        dEl.className = 'cal-dow';
        dEl.textContent = dow;
        grid.appendChild(dEl);
      }

      const cells = buildMonthGrid(calYear, calMonth, filtered, now);
      for (const cell of cells) {
        const cellBtn = doc.createElement('button');
        cellBtn.type = 'button';
        cellBtn.className = 'cal-cell';
        if (!cell.inCurrentMonth) cellBtn.classList.add('other-month');
        if (cell.isToday) cellBtn.classList.add('today');
        if (selectedDateKey === cell.dateKey) cellBtn.classList.add('selected');

        const dayNum = doc.createElement('span');
        dayNum.textContent = String(cell.day);
        cellBtn.appendChild(dayNum);

        if (cell.items.length > 0) {
          const dots = doc.createElement('div');
          dots.className = 'cal-dots';
          for (const it of cell.items.slice(0, 5)) {
            const dot = doc.createElement('span');
            dot.className = 'cal-dot';
            const done = it.status === 'submitted' || Boolean(localDoneState[it.id]);
            if (done) {
              dot.style.background = '#16a34a';
            } else {
              const urg = computeCountdown(it.dueAt, now).urgency;
              dot.style.background =
                urg === 'urgent' ? '#e11d48' : urg === 'warning' ? '#d97706' : getCourseColor(it.courseName);
            }
            dots.appendChild(dot);
          }
          cellBtn.appendChild(dots);
        }

        cellBtn.addEventListener('click', () => {
          selectedDateKey = selectedDateKey === cell.dateKey ? null : cell.dateKey;
          render();
        });
        grid.appendChild(cellBtn);
      }

      calWrap.appendChild(grid);
      bodyWrap.appendChild(calWrap);

      if (selectedDateKey) {
        const daySet = new Set(
          cells.find((c) => c.dateKey === selectedDateKey)?.items.map((i) => i.id) ?? []
        );
        displayItems = filtered.filter((i) => daySet.has(i.id));
      }
    }

    // List
    if (displayItems.length === 0) {
      const empty = doc.createElement('div');
      empty.className = 'empty';
      empty.textContent =
        visibleBaseItems.length === 0
          ? '直近の課題締切は見つかりませんでした。'
          : '条件に一致する課題がありません。';
      bodyWrap.appendChild(empty);
    } else {
      const ul = doc.createElement('ul');
      ul.className = 'list';

      for (const item of displayItems) {
        const isDone = item.status === 'submitted' || Boolean(localDoneState[item.id]);
        const cd = computeCountdown(item.dueAt, now);
        const meta = itemMetaState[item.id] ?? {};

        const li = doc.createElement('li');
        li.className = `item urgency-${cd.urgency}${isDone ? ' is-done' : ''}`;

        const check = doc.createElement('input');
        check.type = 'checkbox';
        check.checked = isDone;
        check.title = 'ローカル上で完了としてマーク（LMS側には送信されません）';
        check.addEventListener('change', async () => {
          localDoneState = await toggleLocalDone(item.id, check.checked);
          render();
        });
        li.appendChild(check);

        const mainDiv = doc.createElement('div');
        mainDiv.className = 'item-main';

        const titleRow = doc.createElement('div');
        titleRow.className = 'item-title-row';

        const link = doc.createElement('a');
        link.className = 'item-title';
        link.href = item.url;
        link.textContent = item.title;
        titleRow.appendChild(link);

        if (meta.priority === 'high') {
          const pTag = doc.createElement('span');
          pTag.className = 'prio-tag';
          pTag.textContent = '優先:高';
          titleRow.appendChild(pTag);
        }
        if (meta.calendarAddedAt) {
          const added = doc.createElement('span');
          added.className = 'added-tag';
          added.textContent = 'カレンダー追加済';
          titleRow.appendChild(added);
        }

        mainDiv.appendChild(titleRow);

        const metaRow = doc.createElement('div');
        metaRow.className = 'item-meta';
        const dot = doc.createElement('span');
        dot.className = 'course-dot';
        dot.style.background = getCourseColor(item.courseName);
        metaRow.appendChild(dot);
        const notePart = meta.note ? ` / メモ: ${meta.note}` : '';
        metaRow.appendChild(
          doc.createTextNode(
            `${item.courseName} / 締切: ${formatCompactDueDate(item.dueAt)}${notePart}`
          )
        );
        mainDiv.appendChild(metaRow);

        li.appendChild(mainDiv);

        const rightDiv = doc.createElement('div');
        rightDiv.className = 'item-right';

        const badge = doc.createElement('span');
        badge.className = isDone ? 'badge badge-done' : `badge badge-${cd.urgency}`;
        badge.textContent = isDone ? '完了済' : cd.label;
        rightDiv.appendChild(badge);

        const calLink = doc.createElement('a');
        calLink.className = 'cal-link';
        calLink.href = buildCalendarAddUrl(item, calProvider, meta.note);
        calLink.target = '_blank';
        calLink.rel = 'noopener noreferrer';
        calLink.textContent = calBtnLabel;
        calLink.addEventListener('click', () => {
          void updateItemMeta(item.id, { calendarAddedAt: Date.now() }).then((next) => {
            itemMetaState = next;
          });
        });
        rightDiv.appendChild(calLink);

        li.appendChild(rightDiv);
        ul.appendChild(li);
      }

      bodyWrap.appendChild(ul);
    }

    const footer = doc.createElement('div');
    footer.className = 'footer';
    const leftNote = doc.createElement('span');
    leftNote.textContent = `取得元: ${params.sourceLabel} / 外部送信なし`;
    const rightNote = doc.createElement('span');
    rightNote.textContent = `表示: ${displayItems.length} / ${visibleBaseItems.length}件`;
    footer.appendChild(leftNote);
    footer.appendChild(rightNote);
    bodyWrap.appendChild(footer);

    card.appendChild(bodyWrap);
    shadow.appendChild(card);
  }

  render();

  const themeObserver = new MutationObserver(() => {
    const darkNow = doc.documentElement.classList.contains('elms-helper-dark');
    host?.setAttribute('data-theme', darkNow ? 'dark' : 'light');
  });
  themeObserver.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
}
