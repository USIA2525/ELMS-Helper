import { describe, expect, it } from 'vitest';
import { computeCountdown } from '../src/shared/countdown';

const HOUR = 60 * 60 * 1000;

describe('computeCountdown', () => {
  const now = new Date(2026, 11, 27, 12, 0, 0).getTime();

  it('marks overdue items correctly', () => {
    const res = computeCountdown(now - 2 * HOUR, now);
    expect(res.urgency).toBe('overdue');
    expect(res.label).toBe('期限切れ (2時間前)');
  });

  it('marks items within 24 hours as urgent', () => {
    const res = computeCountdown(now + 6 * HOUR + 30 * 60 * 1000, now);
    expect(res.urgency).toBe('urgent');
    expect(res.label).toBe('あと6時間30分');
  });

  it('marks items at exact 24 hours as urgent', () => {
    const res = computeCountdown(now + 24 * HOUR, now);
    expect(res.urgency).toBe('urgent');
    expect(res.label).toBe('あと1日');
  });

  it('marks items between 24h and 72h as warning', () => {
    const res = computeCountdown(now + 50 * HOUR, now);
    expect(res.urgency).toBe('warning');
    expect(res.label).toBe('あと2日2時間');
  });

  it('marks items beyond 72h as normal', () => {
    const res = computeCountdown(now + 10 * 24 * HOUR, now);
    expect(res.urgency).toBe('normal');
    expect(res.label).toBe('あと10日');
  });
});
