/**
 * Normalizes and validates user-entered Moodle site URLs/domains for optional_host_permissions.
 */
export function normalizeMoodleOrigin(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function originToMatchPattern(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/*`;
}
