// The tab heads' pure rules (R4): when a head pins, where the stuck tab bar ends, and
// which chip gets focus after one is removed.
import { describe, expect, it } from 'vitest';
import { chipToFocus } from '../../src/lib/page-dom';
import { DESKTOP, headPinned, PHONE, tabsBottom } from '../../src/lib/sticky';

describe('headPinned', () => {
  it('pins once the sentinel has scrolled under the tab bar', () => {
    expect(headPinned(true, true, 40, 51)).toBe(true);
    expect(headPinned(true, true, -300, 51)).toBe(true);
  });

  it('stays unpinned at or below the tab bar', () => {
    expect(headPinned(true, true, 51, 51)).toBe(false);
    expect(headPinned(true, true, 400, 0)).toBe(false);
  });

  it('never pins on phones or while the tab is hidden', () => {
    expect(headPinned(false, true, -300, 51)).toBe(false);
    expect(headPinned(true, false, -300, 51)).toBe(false);
  });
});

describe('tabsBottom', () => {
  it('is 0 without a document or tab bar', () => {
    expect(tabsBottom()).toBe(0);
    expect(tabsBottom(false)).toBe(0);
  });
});

describe('breakpoints', () => {
  it('splits phones and desktop at 700/701px', () => {
    expect(PHONE).toBe('(max-width: 700px)');
    expect(DESKTOP).toBe('(min-width: 701px)');
  });
});

describe('chipToFocus', () => {
  it('focuses the chip that moved into the removed one’s place', () => {
    expect(chipToFocus(0, 3)).toBe(0);
    expect(chipToFocus(1, 2)).toBe(1);
  });

  it('focuses the new last chip after removing the last', () => {
    expect(chipToFocus(3, 3)).toBe(2);
  });

  it('returns null when no chips are left (focus the count)', () => {
    expect(chipToFocus(0, 0)).toBeNull();
  });
});
