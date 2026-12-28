import { formatCompactDueDate } from '../shared/dateParser';
import { normalizeMoodleOrigin, originToMatchPattern } from '../shared/domainUtils';
import {
  clearDeadlineCache,
  getDeadlineCache,
  getSettings,
  saveSettings,
} from '../shared/storage';
import { applyUiTheme } from '../shared/theme';
import type { CalendarProvider, DarkModeSetting, ExtensionSettings } from '../shared/types';

const bannerEl = document.getElementById('status-banner') as HTMLDivElement;
const openLmsBtn = document.getElementById('options-open-lms-btn') as HTMLAnchorElement;
const moodleExportBtn = document.getElementById('options-moodle-export-btn') as HTMLAnchorElement;
const calProviderEl = document.getElementById('opt-cal-provider') as HTMLSelectElement;
const icsAlarmsEl = document.getElementById('opt-ics-alarms') as HTMLInputElement;
const darkModeEl = document.getElementById('opt-dark-mode') as HTMLSelectElement;
const countdownEl = document.getElementById('opt-countdown') as HTMLInputElement;
const highlightEl = document.getElementById('opt-highlight') as HTMLInputElement;
const dashboardEl = document.getElementById('opt-dashboard') as HTMLInputElement;
const tableControlsEl = document.getElementById('opt-table-controls') as HTMLInputElement;
const notificationsEl = document.getElementById('opt-notifications') as HTMLInputElement;
const badgeCountEl = document.getElementById('opt-badge-count') as HTMLInputElement;
const cacheEl = document.getElementById('opt-cache') as HTMLInputElement;
const leadCheckboxes = Array.from(document.querySelectorAll<HTMLInputElement>('.opt-lead'));
const domainInputEl = document.getElementById('custom-domain-input') as HTMLInputElement;
const addDomainBtn = document.getElementById('add-domain-btn') as HTMLButtonElement;
const domainListEl = document.getElementById('custom-domain-list') as HTMLUListElement;
const hiddenCoursesEl = document.getElementById('opt-hidden-courses') as HTMLTextAreaElement;
const saveHiddenBtn = document.getElementById('save-hidden-courses-btn') as HTMLButtonElement;
const clearCacheBtn = document.getElementById('clear-cache-btn') as HTMLButtonElement;
const cacheMetaEl = document.getElementById('cache-meta-text') as HTMLDivElement;

let currentSettings: ExtensionSettings;

function showStatus(message: string): void {
  bannerEl.textContent = message;
  bannerEl.classList.add('visible');
  window.setTimeout(() => {
    bannerEl.classList.remove('visible');
  }, 2600);
}

async function refreshOpenLmsLink(): Promise<void> {
  const cache = await getDeadlineCache();
  const origin = currentSettings.customDomains[0] || cache?.lastOrigin || '';
  if (origin) {
    openLmsBtn.href = `${origin}/my/`;
    openLmsBtn.classList.remove('hidden');
    moodleExportBtn.href = `${origin}/calendar/export.php`;
    moodleExportBtn.classList.remove('hidden');
  } else {
    openLmsBtn.classList.add('hidden');
    moodleExportBtn.classList.add('hidden');
  }
}

async function refreshCacheMeta(): Promise<void> {
  const cache = await getDeadlineCache();
  if (!cache || cache.items.length === 0) {
    cacheMetaEl.textContent = '現在キャッシュされている課題データはありません。';
  } else {
    cacheMetaEl.textContent = `${cache.items.length}件キャッシュ中（最終同期: ${formatCompactDueDate(cache.updatedAt)}）`;
  }
}

function renderCustomDomains(): void {
  domainListEl.innerHTML = '';
  if (currentSettings.customDomains.length === 0) {
    const li = document.createElement('li');
    li.textContent = '登録済みサイトはまだありません。お使いの Moodle の URL を追加してください。';
    domainListEl.appendChild(li);
    return;
  }

  for (const origin of currentSettings.customDomains) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = origin;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn btn-danger';
    removeBtn.textContent = '削除';
    removeBtn.addEventListener('click', async () => {
      const nextDomains = currentSettings.customDomains.filter((d) => d !== origin);
      currentSettings = await saveSettings({ customDomains: nextDomains });
      try {
        await chrome.permissions.remove({ origins: [originToMatchPattern(origin)] });
      } catch {
        // ignore if already revoked
      }
      await chrome.runtime.sendMessage({ type: 'ELMS_HELPER_SYNC_DOMAINS' }).catch(() => {});
      renderCustomDomains();
      await refreshOpenLmsLink();
      showStatus(`${origin} を削除しました。`);
    });

    li.appendChild(span);
    li.appendChild(removeBtn);
    domainListEl.appendChild(li);
  }
}

async function saveToggle(partial: Partial<ExtensionSettings>, label: string): Promise<void> {
  currentSettings = await saveSettings(partial);
  await chrome.runtime.sendMessage({ type: 'ELMS_HELPER_CACHE_UPDATED' }).catch(() => {});
  showStatus(`${label}を保存しました。`);
}

async function initOptions(): Promise<void> {
  currentSettings = await getSettings();

  calProviderEl.value = currentSettings.calendarProvider;
  icsAlarmsEl.checked = currentSettings.icsIncludeAlarms;
  darkModeEl.value = currentSettings.darkMode;
  applyUiTheme(currentSettings.darkMode);
  countdownEl.checked = currentSettings.enableCountdownBadges;
  highlightEl.checked = currentSettings.enableSubmissionHighlight;
  dashboardEl.checked = currentSettings.enableDashboardWidget;
  tableControlsEl.checked = currentSettings.enableTableControls;
  notificationsEl.checked = currentSettings.enableNotifications;
  badgeCountEl.checked = currentSettings.enableBadgeCount;
  cacheEl.checked = currentSettings.enableDeadlineCache;
  hiddenCoursesEl.value = currentSettings.hiddenCourses.join('\n');

  for (const cb of leadCheckboxes) {
    cb.checked = currentSettings.notifyLeadHours.includes(Number(cb.value));
  }

  renderCustomDomains();
  await Promise.all([refreshCacheMeta(), refreshOpenLmsLink()]);

  calProviderEl.addEventListener('change', () => {
    void saveToggle(
      { calendarProvider: calProviderEl.value as CalendarProvider },
      'カレンダー連携先'
    );
  });
  icsAlarmsEl.addEventListener('change', () => {
    void saveToggle({ icsIncludeAlarms: icsAlarmsEl.checked }, '.ics リマインダー設定');
  });
  darkModeEl.addEventListener('change', () => {
    const mode = darkModeEl.value as DarkModeSetting;
    applyUiTheme(mode);
    void saveToggle({ darkMode: mode }, '配色設定');
  });
  countdownEl.addEventListener('change', () => {
    void saveToggle({ enableCountdownBadges: countdownEl.checked }, 'カウントダウン設定');
  });
  highlightEl.addEventListener('change', () => {
    void saveToggle({ enableSubmissionHighlight: highlightEl.checked }, '色分け設定');
  });
  dashboardEl.addEventListener('change', () => {
    void saveToggle({ enableDashboardWidget: dashboardEl.checked }, 'ダッシュボード設定');
  });
  tableControlsEl.addEventListener('change', () => {
    void saveToggle({ enableTableControls: tableControlsEl.checked }, 'テーブル制御設定');
  });
  notificationsEl.addEventListener('change', () => {
    void saveToggle({ enableNotifications: notificationsEl.checked }, '通知設定');
  });
  badgeCountEl.addEventListener('change', () => {
    void saveToggle({ enableBadgeCount: badgeCountEl.checked }, 'バッジ件数設定');
  });
  cacheEl.addEventListener('change', () => {
    void saveToggle({ enableDeadlineCache: cacheEl.checked }, 'キャッシュ設定');
  });

  for (const cb of leadCheckboxes) {
    cb.addEventListener('change', () => {
      const hours = leadCheckboxes
        .filter((el) => el.checked)
        .map((el) => Number(el.value))
        .sort((a, b) => b - a);
      void saveToggle({ notifyLeadHours: hours }, '通知タイミング');
    });
  }

  addDomainBtn.addEventListener('click', async () => {
    const normalized = normalizeMoodleOrigin(domainInputEl.value);
    if (!normalized) {
      showStatus('有効な HTTPS URL（例: https://lms.example.ac.jp）を入力してください。');
      return;
    }
    if (currentSettings.customDomains.includes(normalized)) {
      showStatus('このドメインはすでに登録されています。');
      return;
    }

    const granted = await chrome.permissions.request({
      origins: [originToMatchPattern(normalized)],
    });
    if (!granted) {
      showStatus('権限が許可されなかったため追加をキャンセルしました。');
      return;
    }

    const nextDomains = [...currentSettings.customDomains, normalized];
    currentSettings = await saveSettings({ customDomains: nextDomains });
    await chrome.runtime.sendMessage({ type: 'ELMS_HELPER_SYNC_DOMAINS' }).catch(() => {});
    domainInputEl.value = '';
    renderCustomDomains();
    await refreshOpenLmsLink();
    showStatus(`${normalized} を追加しました。対象ページを再読み込みしてください。`);
  });

  saveHiddenBtn.addEventListener('click', () => {
    const courses = hiddenCoursesEl.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    void saveToggle({ hiddenCourses: courses }, '非表示コース設定');
  });

  clearCacheBtn.addEventListener('click', async () => {
    await clearDeadlineCache();
    await chrome.runtime.sendMessage({ type: 'ELMS_HELPER_CACHE_UPDATED' }).catch(() => {});
    await refreshCacheMeta();
    await refreshOpenLmsLink();
    showStatus('保存済みキャッシュを削除しました。');
  });
}

void initOptions();
