import { describe, expect, it } from 'vitest';
import { normalizeMoodleOrigin, originToMatchPattern } from '../src/shared/domainUtils';

describe('domainUtils', () => {
  it('normalizes valid HTTPS Moodle domains', () => {
    const host = 'moodle.example.edu';
    expect(normalizeMoodleOrigin(host)).toBe(`https://${host}`);
    expect(normalizeMoodleOrigin(`https://${host.toUpperCase()}/my/`)).toBe(`https://${host}`);
    expect(originToMatchPattern(`https://${host}`)).toBe(`https://${host}/*`);
  });

  it('rejects insecure HTTP or malformed inputs', () => {
    expect(normalizeMoodleOrigin('http:' + '//moodle.example.edu')).toBeNull();
    expect(normalizeMoodleOrigin('localhost')).toBeNull();
    expect(normalizeMoodleOrigin('')).toBeNull();
  });
});
