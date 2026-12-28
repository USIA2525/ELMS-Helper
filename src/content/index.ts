import { scanAndEnhanceDom } from '../shared/domScanner';
import { extractSesskeyFromDocument, fetchMoodleDeadlines } from '../shared/moodleApi';
import {
  getItemMetaMap,
  getLocalDoneMap,
  getSettings,
  saveDeadlineCache,
} from '../shared/storage';
import type { AssignmentItem } from '../shared/types';
import { isDashboardLikePage, mountDashboardWidget } from './dashboardWidget';

let mutationTimer: number | null = null;

async function runElmsHelper(): Promise<void> {
  try {
    const settings = await getSettings();
    const origin = window.location.origin;

    const scanResult = scanAndEnhanceDom(document, origin, {
      enableCountdownBadges: settings.enableCountdownBadges,
      enableSubmissionHighlight: settings.enableSubmissionHighlight,
      enableTableControls: settings.enableTableControls,
    });

    let apiItems: AssignmentItem[] = [];
    let sourceLabel = 'DOM検出';

    try {
      const sesskey = extractSesskeyFromDocument(document);
      if (sesskey) {
        apiItems = await fetchMoodleDeadlines(origin, sesskey);
        if (apiItems.length > 0) {
          sourceLabel = 'Moodle AJAX';
        }
      }
    } catch {
      // Fail-open to DOM items
    }

    const combinedItems = apiItems.length > 0 ? apiItems : scanResult.domAssignments;

    if (settings.enableDeadlineCache && combinedItems.length > 0) {
      try {
        await saveDeadlineCache(combinedItems, origin);
        chrome.runtime?.sendMessage?.({ type: 'ELMS_HELPER_CACHE_UPDATED' }).catch(() => {});
      } catch {
        // ignore storage/messaging errors
      }
    }

    if (settings.enableDashboardWidget && isDashboardLikePage(window.location.pathname)) {
      try {
        const [localDone, itemMeta] = await Promise.all([getLocalDoneMap(), getItemMetaMap()]);
        mountDashboardWidget(document, {
          items: combinedItems,
          settings,
          localDone,
          itemMeta,
          sourceLabel,
        });
      } catch {
        // Fail-open
      }
    }

    if (document.body && (settings.enableCountdownBadges || settings.enableSubmissionHighlight)) {
      const observer = new MutationObserver(() => {
        if (mutationTimer !== null) {
          window.clearTimeout(mutationTimer);
        }
        mutationTimer = window.setTimeout(() => {
          try {
            scanAndEnhanceDom(document, origin, {
              enableCountdownBadges: settings.enableCountdownBadges,
              enableSubmissionHighlight: settings.enableSubmissionHighlight,
              enableTableControls: settings.enableTableControls,
            });
          } catch {
            // Fail-open
          }
        }, 400);
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }
  } catch {
    // Top-level fail-open
  }
}

void runElmsHelper();
