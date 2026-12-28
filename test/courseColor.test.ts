import { describe, expect, it } from 'vitest';
import { getCourseColor } from '../src/shared/courseColor';

describe('getCourseColor', () => {
  it('returns deterministic hex colors for course names', () => {
    const c1 = getCourseColor('アルゴリズム');
    const c2 = getCourseColor('アルゴリズム');
    const c3 = getCourseColor('  アルゴリズム  ');
    expect(c1).toMatch(/^#[0-9a-f]{6}$/i);
    expect(c1).toBe(c2);
    expect(c1).toBe(c3);
  });
});
