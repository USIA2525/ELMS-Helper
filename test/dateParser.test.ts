import { describe, expect, it } from 'vitest';
import { formatCompactDueDate, parseDeadlineText } from '../src/shared/dateParser';

describe('parseDeadlineText', () => {
  it('parses Japanese Moodle format with spaces and weekday', () => {
    const res = parseDeadlineText('2027年 01月 3日(日曜日) 23:59');
    expect(res).not.toBeNull();
    const d = new Date(res!.timestamp);
    expect(d.getFullYear()).toBe(2027);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(3);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(59);
  });

  it('parses Japanese Moodle format with full-width digits and 午後', () => {
    const res = parseDeadlineText('２０２６年１２月２８日（月） 午後 11:30');
    expect(res).not.toBeNull();
    const d = new Date(res!.timestamp);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(28);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(30);
  });

  it('parses English Moodle DMY format with AM/PM', () => {
    const res = parseDeadlineText('Sunday, 3 January 2027, 11:59 PM');
    expect(res).not.toBeNull();
    const d = new Date(res!.timestamp);
    expect(d.getFullYear()).toBe(2027);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(3);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(59);
  });

  it('parses English Moodle MDY format', () => {
    const res = parseDeadlineText('January 3, 2027, 12:05 AM');
    expect(res).not.toBeNull();
    const d = new Date(res!.timestamp);
    expect(d.getHours()).toBe(0);
    expect(d.getMinutes()).toBe(5);
  });

  it('parses numeric slash and ISO formats', () => {
    const slash = parseDeadlineText('締切: 2027/02/15 17:00');
    expect(slash).not.toBeNull();
    expect(new Date(slash!.timestamp).getMonth()).toBe(1);

    const iso = parseDeadlineText('2027-02-15 17:00');
    expect(iso).not.toBeNull();
    expect(new Date(iso!.timestamp).getDate()).toBe(15);
  });

  it('rejects invalid calendar dates like Feb 30', () => {
    expect(parseDeadlineText('2027年02月30日 23:59')).toBeNull();
  });

  it('ignores plain text without dates', () => {
    expect(parseDeadlineText('提出状況: 未提出')).toBeNull();
  });

  it('formats compact due date cleanly', () => {
    const ts = new Date(2026, 11, 28, 23, 5).getTime();
    expect(formatCompactDueDate(ts)).toBe('12/28(月) 23:05');
  });
});
