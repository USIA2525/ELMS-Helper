import { scanAndEnhanceDom } from '../shared/domScanner';
import { extractSesskeyFromDocument, fetchMoodleDeadlines } from '../shared/moodleApi';
import { getLocalDoneMap, getSettings, saveDeadlineCache } from '../shared/storage';
import type { AssignmentItem } from '../shared/types';
import { isDashboardLikePage, mountDashboardWidget } from './dashboardWidget';

let mutationTimer: number | null = null;

async function runElmsHelper(): Promise<void> {
  try {
    const settings = await getSettings();
    const origin = window.location.origin;

    // 1. Run DOM scan for countdown badges, submission highlighting, and table controls
    const scanResult = scanAndEnhanceDom(document, origin, {
      enableCountdownBadges: settings.enableCountdownBadges,
      enableSubmissionHighlight: settings.enableSubmissionHighlight,
      enableTableControls: settings.enableTableControls,
    });

    // 2. Fetch full upcoming deadlines via Moodle standard AJAX (logged-in session only)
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

    // 3. Cache deadline metadata locally for popup & notifications (no grades/credentials)
    if (settings.enableDeadlineCache && combinedItems.length > 0) {
      try {
        await saveDeadlineCache(combinedItems, origin);
        // Notify service worker to refresh toolbar badge immediately
        chrome.runtime?.sendMessage?.({ type: 'ELMS_HELPER_CACHE_UPDATED' }).catch(() => {});
      } catch {
        // ignore storage/messaging errors
      }
    }

    // 4. Mount Dashboard Aggregation Widget on ELMS top / dashboard / calendar pages
    if (settings.enableDashboardWidget && isDashboardLikePage(window.location.pathname)) {
      try {
        const localDone = await getLocalDoneMap();
        mountDashboardWidget(document, {
          items: combinedItems,
          settings,
          localDone,
          sourceLabel,
        });
      } catch {
        // Fail-open
      }
    }

    // 5. Observe dynamic Moodle AJAX timeline blocks with debounce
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
    // Top-level fail-open: never break the host ELMS page
  }
}

void runElmsHelper();
