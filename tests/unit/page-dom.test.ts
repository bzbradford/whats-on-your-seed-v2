import { describe, expect, it } from 'vitest';
import { rowClickOpens } from '../../src/lib/page-dom';

/** A stand-in click target: `closest` matches when the click is inside one of `inside`. */
const click = (...inside: string[]) => ({
  target: {
    closest: (selector: string) =>
      selector.split(', ').some((s) => inside.includes(s)) ? {} : null,
  } as unknown as Element,
});

describe('rowClickOpens', () => {
  it('a click on the row itself opens the record', () => {
    expect(rowClickOpens(click('td'), () => '')).toBe(true);
  });

  it('a click on a control in the row does not', () => {
    for (const control of ['a', 'button', 'input', 'label'])
      expect(rowClickOpens(click(control), () => '')).toBe(false);
  });

  it('a click that ends a text selection does not', () => {
    expect(rowClickOpens(click('td'), () => 'Maxim')).toBe(false);
  });

  it('works without a target or a selection API', () => {
    expect(rowClickOpens({ target: null })).toBe(true);
  });
});
