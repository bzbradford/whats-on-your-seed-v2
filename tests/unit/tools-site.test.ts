import { describe, expect, it } from 'vitest';
import { showsToolbar } from '../../src/lib/tools-site';

describe('showsToolbar', () => {
  it('is on under the tools site’s path, and always in development', () => {
    expect(showsToolbar('/seed/')).toBe(true);
    expect(showsToolbar('/seed/index.html')).toBe(true);
    expect(showsToolbar('/', true)).toBe(true);
  });
  it('is off at the app’s own addresses and in the offline file', () => {
    for (const path of ['/', '/whats-on-your-seed-v2/', '/home/me/seed/index.html', '/seeds/'])
      expect(showsToolbar(path)).toBe(false);
  });
});
