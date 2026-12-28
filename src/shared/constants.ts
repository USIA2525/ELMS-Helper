import type { ExtensionSettings } from './types';

export const STORAGE_KEYS = {
  SETTINGS: 'elms_helper_settings_v1',
  DEADLINE_CACHE: 'elms_helper_cache_v1',
  LOCAL_DONE: 'elms_helper_local_done_v1',
  ITEM_META: 'elms_helper_item_meta_v1',
  NOTIFIED: 'elms_helper_notified_v1',
} as const;

export const ALARM_NAMES = {
  CHECK_DEADLINES: 'elms_helper_check_deadlines',
} as const;

export const URGENCY_THRESHOLDS_MS = {
  URGENT: 24 * 60 * 60 * 1000,   // 24 hours -> red
  WARNING: 72 * 60 * 60 * 1000,  // 72 hours -> amber/yellow
} as const;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  darkMode: 'auto',
  enableCountdownBadges: true,
  enableSubmissionHighlight: true,
  enableDashboardWidget: true,
  enableTableControls: true,
  enableDeadlineCache: true,
  enableNotifications: true,
  notifyLeadHours: [24, 6],
  enableBadgeCount: true,
  calendarProvider: 'google',
  icsIncludeAlarms: true,
  customDomains: [],
  hiddenCourses: [],
  widgetCollapsed: false,
};

export const DYNAMIC_CONTENT_SCRIPT_IDS = {
  DARK_MODE: 'elms-helper-custom-dark-mode',
  MAIN: 'elms-helper-custom-main',
} as const;
