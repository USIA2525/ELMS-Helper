import { URGENCY_THRESHOLDS_MS } from './constants';
import type { UrgencyLevel } from './types';

export interface CountdownInfo {
  urgency: UrgencyLevel;
  label: string;
  remainingMs: number;
}

/**
 * Computes urgency level and concise Japanese countdown label from due timestamp.
 * Thresholds:
 * - <= 0: overdue (dark gray/black)
 * - <= 24h: urgent (red)
 * - <= 72h: warning (amber/yellow)
 * - > 72h: normal (teal/green)
 */
export function computeCountdown(dueAt: number, now: number = Date.now()): CountdownInfo {
  const diff = dueAt - now;

  if (diff <= 0) {
    const absMinutes = Math.floor(Math.abs(diff) / 60000);
    if (absMinutes < 60) {
      return { urgency: 'overdue', label: `期限切れ (${absMinutes}分前)`, remainingMs: diff };
    }
    const absHours = Math.floor(absMinutes / 60);
    if (absHours < 48) {
      return { urgency: 'overdue', label: `期限切れ (${absHours}時間前)`, remainingMs: diff };
    }
    const absDays = Math.floor(absHours / 24);
    return { urgency: 'overdue', label: `期限切れ (${absDays}日前)`, remainingMs: diff };
  }

  const totalMinutes = Math.ceil(diff / 60000);
  const totalHours = Math.floor(diff / 3600000);
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  const remMinutes = Math.floor((diff % 3600000) / 60000);

  let urgency: UrgencyLevel = 'normal';
  if (diff <= URGENCY_THRESHOLDS_MS.URGENT) {
    urgency = 'urgent';
  } else if (diff <= URGENCY_THRESHOLDS_MS.WARNING) {
    urgency = 'warning';
  }

  let label: string;
  if (totalMinutes < 60) {
    label = `あと${totalMinutes}分`;
  } else if (totalHours < 24) {
    label = remMinutes > 0 ? `あと${totalHours}時間${remMinutes}分` : `あと${totalHours}時間`;
  } else if (days < 7) {
    label = remHours > 0 ? `あと${days}日${remHours}時間` : `あと${days}日`;
  } else {
    label = `あと${days}日`;
  }

  return { urgency, label, remainingMs: diff };
}
