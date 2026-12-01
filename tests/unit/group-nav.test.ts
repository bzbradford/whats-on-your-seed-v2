import { describe, expect, it } from 'vitest';
import { groupNavKey } from '../../src/lib/group-nav';

describe('group heading toolbar keys (roving focus between ↑ and ↓)', () => {
  it('arrows switch between the two buttons; Home and End pick one', () => {
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      expect(groupNavKey(key, 1, true, true)).toBe(-1);
      expect(groupNavKey(key, -1, true, true)).toBe(1);
    }
    expect(groupNavKey('Home', 1, true, true)).toBe(-1);
    expect(groupNavKey('End', -1, true, true)).toBe(1);
  });

  it('never moves to a disabled button, nor for other keys', () => {
    expect(groupNavKey('ArrowLeft', 1, false, true)).toBeNull();
    expect(groupNavKey('End', -1, true, false)).toBeNull();
    expect(groupNavKey('Home', -1, true, true)).toBeNull();
    expect(groupNavKey('Enter', 1, true, true)).toBeNull();
    expect(groupNavKey('Tab', 1, true, true)).toBeNull();
  });
});
