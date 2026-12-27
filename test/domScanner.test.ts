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
});
