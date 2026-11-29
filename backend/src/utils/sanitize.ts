/**
 * Recursively strips MongoDB operator keys ($ and .) and neutralizes basic XSS script tags
 * from untrusted request payloads.
 */
export const sanitizeValue = (value: unknown): unknown => {
  if (typeof value === 'string') {
    return value
      .replace(/<\s*script[^>]*>.*?<\s*\/\s*script\s*>/gi, '')
      .replace(/javascript:/gi, '');
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      cleaned[key] = sanitizeValue(val);
    }
    return cleaned;
  }
  return value;
};
