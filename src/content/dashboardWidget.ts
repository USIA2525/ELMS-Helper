import { buildGoogleCalendarUrl, buildIcsContent } from '../shared/calendar';
import { computeCountdown } from '../shared/countdown';
import { formatCompactDueDate } from '../shared/dateParser';
import { saveSettings, toggleLocalDone } from '../shared/storage';
import type { AssignmentItem, ExtensionSettings, LocalDoneMap, SortMode } from '../shared/types';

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
}
.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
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
.stat-pill.urgent {
  background: #e11d48;
}
.stat-pill.warning {
  background: #d97706;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.btn-header {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-header:hover {
  background: rgba(255, 255, 255, 0.28);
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
.input {
  min-width: 160px;
  flex: 1 1 160px;
}
.check-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}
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
  transition: background 0.12s ease;
}
:host([data-theme="dark"]) .item {
  border-bottom-color: #334155;
}
.item:last-child {
  border-bottom: none;
}
.item.urgency-urgent {
  border-left-color: #e11d48;
}
.item.urgency-warning {
  border-left-color: #d97706;
}
.item.urgency-overdue {
  border-left-color: #475569;
}
.item.urgency-normal {
  border-left-color: #0d9488;
}
.item.is-done {
  opacity: 0.55;
  border-left-color: #16a34a;
}
.item-main {
  min-width: 0;
}
.item-title {
  display: inline-block;
  font-size: 13.5px;
  font-weight: 600;
  color: #0f172a;
  text-decoration: none;
  word-break: break-word;
}
:host([data-theme="dark"]) .item-title {
  color: #f8fafc;
}
.item-title:hover {
  text-decoration: underline;
  color: #0e7490;
}
:host([data-theme="dark"]) .item-title:hover {
  color: #38bdf8;
}
.item.is-done .item-title {
  text-decoration: line-through;
}
.item-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 3px;
  font-size: 11.5px;
  color: #64748b;
}
:host([data-theme="dark"]) .item-meta {
  color: #94a3b8;
}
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
.cal-link:hover {
  background: #f1f5f9;
  border-color: #94a3b8;
}
:host([data-theme="dark"]) .cal-link {
  background: #0f172a;
  border-color: #475569;
  color: #e2e8f0;
}
:host([data-theme="dark"]) .cal-link:hover {
  background: #334155;
}
.empty {
  padding: 20px 16px;
  text-align: center;
  font-size: 13px;
  color: #64748b;
}
:host([data-theme="dark"]) .empty {
  color: #94a3b8;
}
.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 7px 16px;
  font-size: 11px;
  color: #64748b;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
}
:host([data-theme="dark"]) .footer {
  background: #0f172a;
  border-top-color: #334155;
  color: #94a3b8;
}
.hidden {
  display: none !important;
}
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

export interface DashboardWidgetParams {
  items: AssignmentItem[];
  settings: ExtensionSettings;
  localDone: LocalDoneMap;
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
  let searchQuery = '';
  let selectedCourse = 'ALL';
  let sortMode: SortMode = 'due-asc';
  let hideDone = false;
  let collapsed = params.settings.widgetCollapsed;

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
        const hay = `${item.title} ${item.courseName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortMode === 'due-asc') return a.dueAt - b.dueAt;
      if (sortMode === 'due-desc') return b.dueAt - a.dueAt;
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

    const icsBtn = doc.createElement('button');
    icsBtn.type = 'button';
    icsBtn.className = 'btn-header';
    icsBtn.textContent = '.ics 書き出し';
    icsBtn.addEventListener('click', () => {
      const ics = buildIcsContent(filtered);
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.href = url;
      a.download = 'moodle-deadlines.ics';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    headerActions.appendChild(icsBtn);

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

    // Body container
    const bodyWrap = doc.createElement('div');
    if (collapsed) bodyWrap.className = 'hidden';

    // Controls bar
    const controls = doc.createElement('div');
    controls.className = 'controls';

    const searchInput = doc.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'input';
    searchInput.placeholder = '課題名・科目名で絞り込み';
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

    // List
    if (filtered.length === 0) {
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

      for (const item of filtered) {
        const isDone = item.status === 'submitted' || Boolean(localDoneState[item.id]);
        const cd = computeCountdown(item.dueAt, now);

        const li = doc.createElement('li');
        li.className = `item urgency-${cd.urgency}${isDone ? ' is-done' : ''}`;

        // Local completion checkbox (never sent to Moodle)
        const check = doc.createElement('input');
        check.type = 'checkbox';
        check.checked = isDone;
        check.title = 'ローカル上で完了としてマーク（LMS側には送信されません）';
        check.addEventListener('change', async () => {
          localDoneState = await toggleLocalDone(item.id, check.checked);
          render();
        });
        li.appendChild(check);

        // Main title + metadata
        const mainDiv = doc.createElement('div');
        mainDiv.className = 'item-main';

        const link = doc.createElement('a');
        link.className = 'item-title';
        link.href = item.url;
        link.textContent = item.title;
        mainDiv.appendChild(link);

        const meta = doc.createElement('div');
        meta.className = 'item-meta';
        meta.textContent = `${item.courseName} / 締切: ${formatCompactDueDate(item.dueAt)}`;
        mainDiv.appendChild(meta);

        li.appendChild(mainDiv);

        // Right actions (badge + Google Calendar button)
        const rightDiv = doc.createElement('div');
        rightDiv.className = 'item-right';

        const badge = doc.createElement('span');
        badge.className = isDone ? 'badge badge-done' : `badge badge-${cd.urgency}`;
        badge.textContent = isDone ? '完了済' : cd.label;
        rightDiv.appendChild(badge);

        const calLink = doc.createElement('a');
        calLink.className = 'cal-link';
        calLink.href = buildGoogleCalendarUrl(item);
        calLink.target = '_blank';
        calLink.rel = 'noopener noreferrer';
        calLink.textContent = 'Googleカレンダー';
        rightDiv.appendChild(calLink);

        li.appendChild(rightDiv);
        ul.appendChild(li);
      }

      bodyWrap.appendChild(ul);
    }

    // Footer
    const footer = doc.createElement('div');
    footer.className = 'footer';
    const leftNote = doc.createElement('span');
    leftNote.textContent = `取得元: ${params.sourceLabel} / 外部送信なし`;
    const rightNote = doc.createElement('span');
    rightNote.textContent = `表示: ${filtered.length} / ${visibleBaseItems.length}件`;
    footer.appendChild(leftNote);
    footer.appendChild(rightNote);
    bodyWrap.appendChild(footer);

    card.appendChild(bodyWrap);
    shadow.appendChild(card);
  }

  render();

  // Keep widget theme synced if dark mode class toggles on html
  const themeObserver = new MutationObserver(() => {
    const darkNow = doc.documentElement.classList.contains('elms-helper-dark');
    host?.setAttribute('data-theme', darkNow ? 'dark' : 'light');
  });
  themeObserver.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
}
