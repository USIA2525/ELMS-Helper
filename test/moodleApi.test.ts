import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  extractSesskeyFromDocument,
  fetchMoodleDeadlines,
  parseMoodleEvents,
} from '../src/shared/moodleApi';

const ORIGIN = 'https://lms.example.ac.jp';

describe('moodleApi', () => {
  it('extracts sesskey from hidden input or logout link or inline script', () => {
    const dom1 = new JSDOM('<form><input name="sesskey" value="AbC123XyZ9" /></form>');
    expect(extractSesskeyFromDocument(dom1.window.document)).toBe('AbC123XyZ9');

    const dom2 = new JSDOM('<a href="/login/logout.php?sesskey=Key9876543">Logout</a>');
    expect(extractSesskeyFromDocument(dom2.window.document)).toBe('Key9876543');

    const dom3 = new JSDOM(`<script>M.cfg = {"wwwroot":"${ORIGIN}","sesskey":"ScriptKey12"};</script>`);
    expect(extractSesskeyFromDocument(dom3.window.document)).toBe('ScriptKey12');
  });

  it('normalizes and deduplicates Moodle events sorted by dueAt', () => {
    const items = parseMoodleEvents(
      [
        {
          id: 20,
          name: '課題B',
          timesort: 1800000200,
          course: { fullname: 'アルゴリズム' },
          action: { url: '/mod/assign/view.php?id=20' },
        },
        {
          id: 10,
          name: '課題A',
          timesort: 1800000100,
          course: { fullname: 'データベース' },
          url: `${ORIGIN}/mod/assign/view.php?id=10`,
        },
        {
          id: 10,
          name: '課題A 重複',
          timesort: 1800000100,
          course: { fullname: 'データベース' },
        },
      ],
      ORIGIN
    );

    expect(items).toHaveLength(2);
    expect(items[0].id).toBe('moodle-10');
    expect(items[1].id).toBe('moodle-20');
    expect(items[1].url).toBe(`${ORIGIN}/mod/assign/view.php?id=20`);
  });

  it('falls back to upcoming view when timesort returns an error', async () => {
    let callCount = 0;
    const mockFetch: typeof fetch = (async () => {
      callCount++;
      if (callCount === 1) {
        return new Response(JSON.stringify([{ error: true }]), { status: 200 });
      }
      return new Response(
        JSON.stringify([
          {
            error: false,
            data: {
              events: [
                {
                  id: 55,
                  name: '小テスト1',
                  timestart: 1800005000,
                  course: { shortname: 'OS' },
                  url: `${ORIGIN}/mod/quiz/view.php?id=55`,
                },
              ],
            },
          },
        ]),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const items = await fetchMoodleDeadlines(ORIGIN, 'SessKey123', mockFetch);
    expect(callCount).toBe(2);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('小テスト1');
  });
});
