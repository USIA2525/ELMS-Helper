import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { detectSubmissionStatus, scanAndEnhanceDom } from '../src/shared/domScanner';

describe('domScanner', () => {
  it('classifies submitted vs unsubmitted Japanese and English labels accurately', () => {
    expect(detectSubmissionStatus('評定のため提出済み')).toBe('submitted');
    expect(detectSubmissionStatus('Submitted for grading')).toBe('submitted');
    expect(detectSubmissionStatus('未提出')).toBe('unsubmitted');
    expect(detectSubmissionStatus('下書き (未提出)')).toBe('unsubmitted');
    expect(detectSubmissionStatus('No attempt')).toBe('unsubmitted');
    expect(detectSubmissionStatus('Not submitted')).toBe('unsubmitted');
    expect(detectSubmissionStatus('ただの説明文')).toBe('unknown');
  });

  it('injects countdown badges, highlights rows, and stays idempotent on rescan', () => {
    const now = new Date(2027, 0, 3, 12, 0, 0).getTime();
    const dom = new JSDOM(`
      <html><body>
        <h1>アルゴリズムとデータ構造</h1>
        <table class="generaltable">
          <tbody>
            <tr>
              <td><a href="/mod/assign/view.php?id=1">課題1</a></td>
              <td>2027年 01月 3日(日曜日) 23:59</td>
              <td>未提出</td>
            </tr>
            <tr>
              <td><a href="/mod/assign/view.php?id=2">課題2</a></td>
              <td>2027年 01月 5日(火曜日) 23:59</td>
              <td>評定のため提出済み</td>
            </tr>
          </tbody>
        </table>
      </body></html>
    `);

    const first = scanAndEnhanceDom(dom.window.document, 'https://lms.example.ac.jp', {
      enableCountdownBadges: true,
      enableSubmissionHighlight: true,
      enableTableControls: true,
      now,
    });

    expect(first.badgesAdded).toBe(2);
    expect(first.rowsHighlighted).toBe(2);
    expect(first.domAssignments).toHaveLength(2);
    expect(dom.window.document.querySelectorAll('.elms-helper-badge')).toHaveLength(2);
    expect(dom.window.document.querySelectorAll('.elms-helper-row-unsubmitted')).toHaveLength(1);
    expect(dom.window.document.querySelectorAll('.elms-helper-row-submitted')).toHaveLength(1);
    expect(dom.window.document.querySelectorAll('.elms-helper-table-toolbar')).toHaveLength(1);

    // Rescanning must not duplicate badges or toolbars
    const second = scanAndEnhanceDom(dom.window.document, 'https://lms.example.ac.jp', {
      enableCountdownBadges: true,
      enableSubmissionHighlight: true,
      enableTableControls: true,
      now,
    });

    expect(second.badgesAdded).toBe(0);
    expect(dom.window.document.querySelectorAll('.elms-helper-badge')).toHaveLength(2);
    expect(dom.window.document.querySelectorAll('.elms-helper-table-toolbar')).toHaveLength(1);
  });

  it('does not attach overdue badges or table toolbar to quiz attempt summary tables', () => {
    const now = new Date(2026, 11, 28, 23, 30, 0).getTime();
    const dom = new JSDOM(`
      <html><body>
        <h1>Unit 4: Reflection</h1>
        <div class="activity-dates">
          <div><strong>開始済み:</strong> 2026年 12月 22日(火曜日) 16:20</div>
          <div><strong>終了予定:</strong> 2027年 01月 5日(火曜日) 15:10</div>
        </div>
        <table class="generaltable">
          <tbody>
            <tr><th>ステータス</th><td>終了</td></tr>
            <tr><th>開始日時</th><td>2026年 12月 26日(土曜日) 16:45</td></tr>
            <tr><th>完了日時</th><td>2026年 12月 26日(土曜日) 16:58</td></tr>
            <tr><th>継続時間</th><td>13 分 16 秒</td></tr>
            <tr><th>評点</th><td>未評定</td></tr>
          </tbody>
        </table>
      </body></html>
    `);

    const result = scanAndEnhanceDom(dom.window.document, 'https://lms.example.ac.jp', {
      enableCountdownBadges: true,
      enableSubmissionHighlight: true,
      enableTableControls: true,
      now,
    });

    expect(result.badgesAdded).toBe(0);
    expect(dom.window.document.querySelectorAll('.elms-helper-badge')).toHaveLength(0);
    expect(dom.window.document.querySelectorAll('.elms-helper-table-toolbar')).toHaveLength(0);
  });

  it('skips non-deadline timestamps in assignment submission detail tables (JP & EN)', () => {
    const now = new Date(2026, 11, 28, 23, 30, 0).getTime();
    const dom = new JSDOM(`
      <html><body>
        <table class="generaltable submissionsummarytable">
          <tbody>
            <tr><th>最終更新</th><td>2026年 12月 25日(金曜日) 10:00</td></tr>
            <tr><th>Started on</th><td>Friday, 25 December 2026, 10:00 AM</td></tr>
            <tr><th>Completed on</th><td>Friday, 25 December 2026, 10:15 AM</td></tr>
            <tr><th>締切日時</th><td>2027年 01月 5日(火曜日) 15:10</td></tr>
          </tbody>
        </table>
      </body></html>
    `);

    const result = scanAndEnhanceDom(dom.window.document, 'https://lms.example.ac.jp', {
      enableCountdownBadges: true,
      enableSubmissionHighlight: true,
      enableTableControls: true,
      now,
    });

    expect(result.badgesAdded).toBe(1);
    expect(dom.window.document.querySelectorAll('.elms-helper-badge')).toHaveLength(1);
    expect(dom.window.document.querySelectorAll('.elms-helper-table-toolbar')).toHaveLength(0);
  });
});