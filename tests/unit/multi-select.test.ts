import { describe, expect, it } from 'vitest';
import {
  matchOptions,
  matchStatus,
  moveIndex,
  scrollOptionIntoView,
  spaceToggles,
} from '../../src/lib/multi-select';

const options = [
  {
    value: 'Corn (field) (seed treatment)',
    label: 'Corn (field) (seed treatment)',
    short: 'Corn (field)',
  },
  { value: 'Fungicide', label: 'Fungicide' },
  { value: 'NONE', label: 'None reported by EPA' },
  { value: 'Bayer Cropscience, Lp', label: 'Bayer Cropscience, Lp' },
];

describe('matchOptions', () => {
  it('keeps every option, in order, for blank text', () => {
    expect(matchOptions(options, '  ')).toEqual(options);
  });

  it('matches every typed word anywhere in the label, ignoring case', () => {
    expect(matchOptions(options, 'FUNG').map((o) => o.value)).toEqual(['Fungicide']);
    expect(matchOptions(options, 'crop bayer').map((o) => o.value)).toEqual([
      'Bayer Cropscience, Lp',
    ]);
    expect(matchOptions(options, 'reported epa').map((o) => o.value)).toEqual(['NONE']);
    expect(matchOptions(options, 'corn  field').map((o) => o.value)).toHaveLength(1);
    expect(matchOptions(options, 'xyz')).toEqual([]);
  });
});

describe('moveIndex', () => {
  it('moves down and up without wrapping', () => {
    expect(moveIndex('ArrowDown', -1, 3)).toBe(0);
    expect(moveIndex('ArrowDown', 2, 3)).toBe(2);
    expect(moveIndex('ArrowUp', 0, 3)).toBe(0);
    expect(moveIndex('ArrowUp', -1, 3)).toBe(2);
  });

  it('jumps to the ends and by pages', () => {
    expect(moveIndex('Home', 5, 20)).toBe(0);
    expect(moveIndex('End', 0, 20)).toBe(19);
    expect(moveIndex('PageDown', 15, 20)).toBe(19);
    expect(moveIndex('PageDown', -1, 20)).toBe(10);
    expect(moveIndex('PageUp', 15, 20)).toBe(5);
    expect(moveIndex('PageUp', 3, 20)).toBe(0);
  });

  it('has nothing to highlight in an empty list, and clamps a stale index', () => {
    expect(moveIndex('ArrowDown', 0, 0)).toBe(-1);
    expect(moveIndex('ArrowDown', 9, 3)).toBe(2);
  });
});

describe('keyboard helpers', () => {
  it('Space toggles until something is typed, and again after arrowing', () => {
    expect(spaceToggles('', false)).toBe(true);
    expect(spaceToggles('bayer', false)).toBe(false);
    expect(spaceToggles('bayer', true)).toBe(true);
  });

  it('describes the narrowed list for screen readers only while filtering', () => {
    expect(matchStatus(14, 14, '')).toBe('');
    expect(matchStatus(3, 14, 'co')).toBe('3 of 14 options');
    expect(matchStatus(0, 14, 'zz')).toBe('No matching options');
  });
});

describe('scrollOptionIntoView', () => {
  const list = (scrollTop: number) => ({ scrollTop, clientHeight: 200 });
  it('leaves an option already in view alone', () => {
    const l = list(100);
    scrollOptionIntoView(l, { offsetTop: 150, offsetHeight: 36 });
    expect(l.scrollTop).toBe(100);
  });
  it('scrolls up to an option above, with a 4px margin', () => {
    const l = list(100);
    scrollOptionIntoView(l, { offsetTop: 40, offsetHeight: 36 });
    expect(l.scrollTop).toBe(36);
  });
  it('scrolls down to an option below, with a 4px margin', () => {
    const l = list(0);
    scrollOptionIntoView(l, { offsetTop: 300, offsetHeight: 36 });
    expect(l.scrollTop).toBe(140);
  });
});
