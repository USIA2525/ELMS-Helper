import { describe, expect, it } from 'vitest';
import { buildMonthGrid, toDateKey } from '../src/shared/miniCalendar';
import type { AssignmentItem } from '../src/shared/types';

describe('miniCalendar', () => {
  it('builds a 42-cell grid and groups assignments by local day', () => {
    const now = new Date(2027, 0, 4, 10, 0, 0).getTime();
    const origin = 'https://lms.example.ac.jp';
    const item: AssignmentItem = {
      id: 'm1',
      title: '課題1',
      courseName: 'OS',
      dueAt: new Date(2027, 0, 4, 23, 59, 0).getTime(),
      url: `${origin}/mod/assign/view.php?id=1`,
      origin,
      status: 'unsubmitted',
      source: 'moodle-ajax',
    };

    const grid = buildMonthGrid(2027, 0, [item], now);
    expect(grid).toHaveLength(42);

    const key = toDateKey(item.dueAt);
    const cell = grid.find((c) => c.dateKey === key);
    expect(cell).toBeDefined();
    expect(cell?.isToday).toBe(true);
    expect(cell?.inCurrentMonth).toBe(true);
    expect(cell?.items).toHaveLength(1);
    expect(cell?.items[0].id).toBe('m1');
  });
});
