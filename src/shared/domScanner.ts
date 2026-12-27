import { computeCountdown } from './countdown';
import { parseDeadlineText } from './dateParser';
import type { AssignmentItem, SubmissionStatus } from './types';

const BADGE_CLASS = 'elms-helper-badge';
const PROCESSED_ATTR = 'data-elms-helper-done';
const ROW_STATUS_ATTR = 'data-elms-helper-status';
const TABLE_CTRL_ATTR = 'data-elms-helper-table-ctrl';

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'CODE',
  'PRE',
  'SVG',
  'CANVAS',
  'IFRAME',
  'BUTTON',
]);

const SUBMITTED_PATTERNS = [
  /評定のため提出済み/,
  /提出済み/,
  /提出完了/,
  /採点済み/,
  /評定済み/,
  /submitted\s+for\s+grading/i,
  /\bsubmitted\b/i,
  /\bgraded\b/i,
];

const UNSUBMITTED_PATTERNS = [
  /未提出/,
  /提出なし/,
  /提出されていません/,
  /下書き\s*[(（]未提出[)）]/,
  /no\s+attempt/i,
  /not\s+submitted/i,
  /nothing\s+has\s+been\s+submitted/i,
  /\boverdue\b/i,
];

export function detectSubmissionStatus(text: string): SubmissionStatus {
  if (!text) return 'unknown';
  // Check unsubmitted first so "下書き(未提出)" or "Not submitted" isn't misclassified by "submitted"
  for (const re of UNSUBMITTED_PATTERNS) {
    if (re.test(text)) return 'unsubmitted';
  }
  for (const re of SUBMITTED_PATTERNS) {
    if (re.test(text)) return 'submitted';
  }
  return 'unknown';
}

function isInsideSkippedElement(node: Node): boolean {
  let el: Element | null = node.nodeType === 1 ? (node as Element) : node.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.id === 'elms-helper-dashboard-host') return true;
    if (el.classList?.contains(BADGE_CLASS)) return true;
    if (el.classList?.contains('elms-helper-table-toolbar')) return true;
    if (el.getAttribute('contenteditable') === 'true') return true;
    el = el.parentElement;
  }
  return false;
}

export interface ScanOptions {
  enableCountdownBadges: boolean;
  enableSubmissionHighlight: boolean;
  enableTableControls: boolean;
  now?: number;
}

export interface ScanResult {
  badgesAdded: number;
  rowsHighlighted: number;
  domAssignments: AssignmentItem[];
}

/**
 * Selector-independent DOM scanner:
 * 1. Finds deadline date strings in Moodle pages and appends colored countdown badges.
 * 2. Highlights submitted vs unsubmitted rows/cards.
 * 3. Extracts DOM-based assignments as fallback when Moodle AJAX is unavailable.
 * 4. Adds non-destructive filter/sort toolbar above Moodle assignment tables.
 *
 * Strictly fail-open: never modifies form inputs or throws to the host page.
 */
export function scanAndEnhanceDom(
  doc: Document,
  origin: string,
  options: ScanOptions
): ScanResult {
  const now = options.now ?? Date.now();
  let badgesAdded = 0;
  let rowsHighlighted = 0;
  const domAssignments: AssignmentItem[] = [];
  const seenDomIds = new Set<string>();

  if (!doc.body) {
    return { badgesAdded, rowsHighlighted, domAssignments };
  }

  // 1. Scan candidate text elements for deadline dates
  if (options.enableCountdownBadges) {
    const candidates = doc.body.querySelectorAll(
      'td, dd, time, span, div.event-name-container, div.description, li, p, small'
    );

    for (const el of Array.from(candidates)) {
      try {
        if (el.hasAttribute(PROCESSED_ATTR)) continue;
        if (isInsideSkippedElement(el)) continue;
        // Avoid container nodes that hold many nested blocks (only process leaf-ish elements)
        if (el.querySelector('table, ul, ol, section, article, form')) continue;
        if (el.querySelector(`.${BADGE_CLASS}`)) {
          el.setAttribute(PROCESSED_ATTR, '1');
          continue;
        }

        const text = (el.textContent || '').trim();
        if (!text || text.length < 10 || text.length > 220) continue;

        // Skip if a child element already contains the exact same date text (avoid duplicate badges)
        const parsed = parseDeadlineText(text);
        if (!parsed) continue;

        let childHasDate = false;
        for (const child of Array.from(el.children)) {
          if (parseDeadlineText(child.textContent || '')) {
            childHasDate = true;
            break;
          }
        }
        if (childHasDate) continue;

        const info = computeCountdown(parsed.timestamp, now);
        const badge = doc.createElement('span');
        badge.className = `${BADGE_CLASS} elms-helper-badge--${info.urgency}`;
        badge.textContent = info.label;
        badge.title = `締切: ${parsed.matchedText}`;
        badge.setAttribute('data-elms-due', String(parsed.timestamp));

        el.appendChild(badge);
        el.setAttribute(PROCESSED_ATTR, '1');
        badgesAdded++;

        // Try to extract fallback assignment item if inside a row/item with a link
        const row = el.closest('tr, li, .event, .list-group-item, .activity');
        if (row) {
          const link = row.querySelector<HTMLAnchorElement>(
            'a[href*="/mod/assign/"], a[href*="/mod/quiz/"], a[href*="/mod/forum/"], a[href*="/mod/workshop/"], a[href*="/mod/"]'
          );
          if (link && link.textContent?.trim()) {
            const url = new URL(link.getAttribute('href') || '', origin).toString();
            const id = `dom-${url}-${parsed.timestamp}`;
            if (!seenDomIds.has(id)) {
              seenDomIds.add(id);
              const status = detectSubmissionStatus(row.textContent || '');
              const courseTitle =
                doc.querySelector('h1, .page-header-headings h1')?.textContent?.trim() || 'LMS';
              domAssignments.push({
                id,
                title: link.textContent.trim(),
                courseName: courseTitle,
                dueAt: parsed.timestamp,
                url,
                origin,
                status,
                source: 'dom',
              });
            }
          }
        }
      } catch {
        // Fail-open per element
      }
    }
  }

  // 2. Submission status highlighting on table rows and Moodle timeline/activity items
  if (options.enableSubmissionHighlight) {
    const rows = doc.body.querySelectorAll('table tr, .list-group-item, .activity-item');
    for (const row of Array.from(rows)) {
      try {
        if (row.hasAttribute(ROW_STATUS_ATTR)) continue;
        if (isInsideSkippedElement(row)) continue;
        if (row.querySelector('th') && !row.querySelector('td')) continue;

        const text = (row.textContent || '').trim();
        if (!text || text.length > 600) continue;

        const status = detectSubmissionStatus(text);
        if (status === 'unknown') continue;

        row.setAttribute(ROW_STATUS_ATTR, status);
        if (status === 'unsubmitted') {
          row.classList.add('elms-helper-row-unsubmitted');
        } else if (status === 'submitted') {
          row.classList.add('elms-helper-row-submitted');
        }
        rowsHighlighted++;
      } catch {
        // Fail-open per row
      }
    }
  }

  // 3. Non-destructive sort/filter toolbar above assignment tables
  if (options.enableTableControls) {
    enhanceAssignmentTables(doc);
  }

  return { badgesAdded, rowsHighlighted, domAssignments };
}

function enhanceAssignmentTables(doc: Document): void {
  const tables = doc.body.querySelectorAll<HTMLTableElement>('table.generaltable, table.flexible');
  for (const table of Array.from(tables)) {
    try {
      if (table.hasAttribute(TABLE_CTRL_ATTR)) continue;
      if (isInsideSkippedElement(table)) continue;

      const tbody = table.tBodies[0];
      if (!tbody) continue;
      const rows = Array.from(tbody.rows);
      if (rows.length < 2) continue;

      // Only attach controls if at least 2 rows have detected due dates or submission status
      const relevantRows = rows.filter(
        (r) => r.querySelector('[data-elms-due]') || r.hasAttribute(ROW_STATUS_ATTR)
      );
      if (relevantRows.length < 2) continue;

      table.setAttribute(TABLE_CTRL_ATTR, '1');

      const toolbar = doc.createElement('div');
      toolbar.className = 'elms-helper-table-toolbar';
      toolbar.innerHTML = `
        <span class="elms-helper-toolbar-label">Moodle Helper:</span>
        <label class="elms-helper-toolbar-check">
          <input type="checkbox" data-role="unsubmitted-only" />
          未提出のみ表示
        </label>
        <button type="button" class="elms-helper-toolbar-btn" data-role="sort-due">締切昇順で並べ替え</button>
        <button type="button" class="elms-helper-toolbar-btn" data-role="reset-order">元の順序に戻す</button>
      `;

      // Record original order
      rows.forEach((r, idx) => r.setAttribute('data-elms-orig-idx', String(idx)));

      const unsubCheckbox = toolbar.querySelector<HTMLInputElement>('[data-role="unsubmitted-only"]');
      const sortBtn = toolbar.querySelector<HTMLButtonElement>('[data-role="sort-due"]');
      const resetBtn = toolbar.querySelector<HTMLButtonElement>('[data-role="reset-order"]');

      unsubCheckbox?.addEventListener('change', () => {
        const onlyUnsub = unsubCheckbox.checked;
        for (const r of Array.from(tbody.rows)) {
          const st = r.getAttribute(ROW_STATUS_ATTR);
          if (onlyUnsub && st === 'submitted') {
            r.style.display = 'none';
          } else {
            r.style.display = '';
          }
        }
      });

      sortBtn?.addEventListener('click', () => {
        const currentRows = Array.from(tbody.rows);
        currentRows.sort((a, b) => {
          const dueA = Number(a.querySelector('[data-elms-due]')?.getAttribute('data-elms-due') ?? Number.MAX_SAFE_INTEGER);
          const dueB = Number(b.querySelector('[data-elms-due]')?.getAttribute('data-elms-due') ?? Number.MAX_SAFE_INTEGER);
          return dueA - dueB;
        });
        for (const r of currentRows) {
          tbody.appendChild(r);
        }
      });

      resetBtn?.addEventListener('click', () => {
        const currentRows = Array.from(tbody.rows);
        currentRows.sort((a, b) => {
          const idxA = Number(a.getAttribute('data-elms-orig-idx') ?? 0);
          const idxB = Number(b.getAttribute('data-elms-orig-idx') ?? 0);
          return idxA - idxB;
        });
        for (const r of currentRows) {
          r.style.display = '';
          tbody.appendChild(r);
        }
        if (unsubCheckbox) unsubCheckbox.checked = false;
      });

      table.parentElement?.insertBefore(toolbar, table);
    } catch {
      // Fail-open
    }
  }
}
