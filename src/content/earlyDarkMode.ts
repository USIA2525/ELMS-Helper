import { STORAGE_KEYS } from '../shared/constants';
import type { DarkModeSetting, ExtensionSettings } from '../shared/types';

const DARK_CLASS = 'elms-helper-dark';

function shouldUseDark(mode: DarkModeSetting): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function applyDarkClass(mode: DarkModeSetting): void {
  const root = document.documentElement;
  if (!root) return;
  if (shouldUseDark(mode)) {
    root.classList.add(DARK_CLASS);
  } else {
    root.classList.remove(DARK_CLASS);
  }
}

async function initEarlyDarkMode(): Promise<void> {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;

    const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    const saved = result[STORAGE_KEYS.SETTINGS] as Partial<ExtensionSettings> | undefined;
    let currentMode: DarkModeSetting = saved?.darkMode ?? 'auto';
    applyDarkClass(currentMode);

    // Sync with OS color-scheme changes when in auto mode
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener('change', () => {
      applyDarkClass(currentMode);
    });

    // React live when user toggles dark mode from popup or options
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      const next = changes[STORAGE_KEYS.SETTINGS]?.newValue as Partial<ExtensionSettings> | undefined;
      if (next?.darkMode) {
        currentMode = next.darkMode;
        applyDarkClass(currentMode);
      }
    });
  } catch {
    // Fail-open
  }
}

void initEarlyDarkMode();
