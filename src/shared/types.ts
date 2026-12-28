export type UrgencyLevel = 'overdue' | 'urgent' | 'warning' | 'normal';

export type SubmissionStatus = 'submitted' | 'unsubmitted' | 'unknown';

export type DarkModeSetting = 'off' | 'on' | 'auto';

export type SortMode = 'due-asc' | 'due-desc' | 'course-asc' | 'priority-desc';

export type CalendarProvider = 'google' | 'outlook';

export type ItemPriority = 'high' | 'normal' | 'low';

export interface AssignmentItem {
  /** Stable identifier (e.g. moodle-event-12345 or normalized URL/title+due hash) */
  id: string;
  /** Assignment or activity title */
  title: string;
  /** Course display name */
  courseName: string;
  /** Due timestamp in milliseconds (UTC epoch) */
  dueAt: number;
  /** Direct link to the assignment/activity page */
  url: string;
  /** Origin of the Moodle site (e.g. https://lms.example.ac.jp) */
  origin: string;
  /** Moodle module name if known (assign, quiz, forum, etc.) */
  moduleName?: string;
  /** Submission status derived from API or DOM */
  status: SubmissionStatus;
  /** Data source */
  source: 'moodle-ajax' | 'dom';
}

export interface ExtensionSettings {
  /** Dark mode preference */
  darkMode: DarkModeSetting;
  /** Enable deadline countdown badges on LMS pages */
  enableCountdownBadges: boolean;
  /** Enable submitted/unsubmitted visual highlighting */
  enableSubmissionHighlight: boolean;
  /** Enable dashboard aggregation widget on LMS home/dashboard */
  enableDashboardWidget: boolean;
  /** Enable table filter/sort bar on assignment list pages */
  enableTableControls: boolean;
  /** Enable local deadline caching for popup and notifications */
  enableDeadlineCache: boolean;
  /** Enable browser notifications before deadlines */
  enableNotifications: boolean;
  /** Lead times in hours before deadline to notify (e.g. [24, 6]) */
  notifyLeadHours: number[];
  /** Show count of <=24h unsubmitted items on extension toolbar icon */
  enableBadgeCount: boolean;
  /** Preferred 1-click calendar provider */
  calendarProvider: CalendarProvider;
  /** Include VALARM reminders in exported .ics files */
  icsIncludeAlarms: boolean;
  /** Custom additional Moodle origins (e.g. ["https://lms.example.ac.jp"]) */
  customDomains: string[];
  /** Hidden course names (exact or substring match) */
  hiddenCourses: string[];
  /** Dashboard widget collapsed state */
  widgetCollapsed: boolean;
}

export interface DeadlineCache {
  items: AssignmentItem[];
  updatedAt: number;
  lastOrigin: string;
}

export interface LocalDoneMap {
  /** assignment id -> timestamp marked done locally */
  [assignmentId: string]: number;
}

export interface ItemMeta {
  /** Optional local note (e.g. "Submit via GitHub") */
  note?: string;
  /** Optional priority tag */
  priority?: ItemPriority;
  /** Timestamp when user clicked "Add to Calendar" */
  calendarAddedAt?: number;
}

export interface ItemMetaMap {
  [assignmentId: string]: ItemMeta;
}

export interface NotifiedMap {
  /** `${assignmentId}:${leadHour}` -> notified timestamp */
  [key: string]: number;
}
