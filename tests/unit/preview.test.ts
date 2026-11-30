import { describe, expect, it } from 'vitest';
import { feedbackHref } from '../../src/lib/preview';

describe('feedbackHref', () => {
  it('accepts https and mailto links', () => {
    expect(feedbackHref('https://forms.example.org/x')).toBe('https://forms.example.org/x');
    expect(feedbackHref('mailto:someone@example.org')).toBe('mailto:someone@example.org');
  });

  it('drops missing or unsafe links', () => {
    expect(feedbackHref(null)).toBeNull();
    expect(feedbackHref('')).toBeNull();
    expect(feedbackHref('http://example.org')).toBeNull();
    expect(feedbackHref('javascript:alert(1)')).toBeNull();
  });
});
