import type { AssignmentItem } from './types';

export interface CalendarCell {
  dateKey: string; // YYYY-MM-DD
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  items: AssignmentItem[];
}

export function toDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Builds a 42-cell (6x7, Sunday-start) monthly calendar grid with assignments grouped by local day.
 */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  items: AssignmentItem[],
  now: number = Date.now()
): CalendarCell[] {
  const byDate = new Map<string, AssignmentItem[]>();
  for (const item of items) {
    const key = toDateKey(item.dueAt);
    const list = byDate.get(key) ?? [];
    list.push(item);
    byDate.set(key, list);
  }
  for (const list of byDate.values()) {
    list.sort((a, b) => a.dueAt - b.dueAt);
  }

  const todayKey = toDateKey(now);
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const gridStart = new Date(year, monthIndex, 1 - startWeekday);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const dateKey = toDateKey(d.getTime());
    cells.push({
      dateKey,
      day: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
      isToday: dateKey === todayKey,
      items: byDate.get(dateKey) ?? [],
    });
  }
  return cells;
}
