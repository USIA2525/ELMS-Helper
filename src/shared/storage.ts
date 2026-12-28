import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants';
import type {
  AssignmentItem,
  DeadlineCache,
  ExtensionSettings,
  ItemMeta,
  ItemMetaMap,
  LocalDoneMap,
  NotifiedMap,
} from './types';

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export async function getSettings(): Promise<ExtensionSettings> {
  if (!hasChromeStorage()) return { ...DEFAULT_SETTINGS };
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    const saved = result[STORAGE_KEYS.SETTINGS] as Partial<ExtensionSettings> | undefined;
    return {
      ...DEFAULT_SETTINGS,
      ...(saved ?? {}),
      notifyLeadHours: Array.isArray(saved?.notifyLeadHours)
        ? saved.notifyLeadHours
        : [...DEFAULT_SETTINGS.notifyLeadHours],
      customDomains: Array.isArray(saved?.customDomains) ? saved.customDomains : [],
      hiddenCourses: Array.isArray(saved?.hiddenCourses) ? saved.hiddenCourses : [],
      calendarProvider: saved?.calendarProvider === 'outlook' ? 'outlook' : 'google',
      icsIncludeAlarms: saved?.icsIncludeAlarms ?? DEFAULT_SETTINGS.icsIncludeAlarms,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(partial: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next: ExtensionSettings = {
    ...current,
    ...partial,
  };
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
  }
  return next;
}

export async function getDeadlineCache(): Promise<DeadlineCache | null> {
  if (!hasChromeStorage()) return null;
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.DEADLINE_CACHE);
    const cache = result[STORAGE_KEYS.DEADLINE_CACHE] as DeadlineCache | undefined;
    if (!cache || !Array.isArray(cache.items)) return null;
    return cache;
  } catch {
    return null;
  }
}

export async function saveDeadlineCache(items: AssignmentItem[], origin: string): Promise<void> {
  if (!hasChromeStorage()) return;
  const cache: DeadlineCache = {
    items,
    updatedAt: Date.now(),
    lastOrigin: origin,
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.DEADLINE_CACHE]: cache });
}

export async function clearDeadlineCache(): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.remove([STORAGE_KEYS.DEADLINE_CACHE, STORAGE_KEYS.NOTIFIED]);
}

export async function getLocalDoneMap(): Promise<LocalDoneMap> {
  if (!hasChromeStorage()) return {};
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.LOCAL_DONE);
    return (result[STORAGE_KEYS.LOCAL_DONE] as LocalDoneMap | undefined) ?? {};
  } catch {
    return {};
  }
}

export async function toggleLocalDone(assignmentId: string, done: boolean): Promise<LocalDoneMap> {
  const map = await getLocalDoneMap();
  if (done) {
    map[assignmentId] = Date.now();
  } else {
    delete map[assignmentId];
  }
  const cutoff = Date.now() - 180 * 24 * 60 * 60 * 1000;
  for (const [key, ts] of Object.entries(map)) {
    if (ts < cutoff) delete map[key];
  }
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEYS.LOCAL_DONE]: map });
  }
  return map;
}

export async function getItemMetaMap(): Promise<ItemMetaMap> {
  if (!hasChromeStorage()) return {};
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.ITEM_META);
    return (result[STORAGE_KEYS.ITEM_META] as ItemMetaMap | undefined) ?? {};
  } catch {
    return {};
  }
}

export async function updateItemMeta(
  assignmentId: string,
  patch: Partial<ItemMeta>
): Promise<ItemMetaMap> {
  const map = await getItemMetaMap();
  const prev = map[assignmentId] ?? {};
  const next: ItemMeta = { ...prev, ...patch };
  if (next.note === '') delete next.note;
  if (!next.note && (!next.priority || next.priority === 'normal') && !next.calendarAddedAt) {
    delete map[assignmentId];
  } else {
    map[assignmentId] = next;
  }
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEYS.ITEM_META]: map });
  }
  return map;
}

export async function getNotifiedMap(): Promise<NotifiedMap> {
  if (!hasChromeStorage()) return {};
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.NOTIFIED);
    return (result[STORAGE_KEYS.NOTIFIED] as NotifiedMap | undefined) ?? {};
  } catch {
    return {};
  }
}

export async function saveNotifiedMap(map: NotifiedMap): Promise<void> {
  if (!hasChromeStorage()) return;
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const pruned: NotifiedMap = {};
  for (const [k, v] of Object.entries(map)) {
    if (v >= cutoff) pruned[k] = v;
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.NOTIFIED]: pruned });
}
