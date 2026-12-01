import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserClipboard, copyText, execCommandCopy } from '../../src/lib/clipboard';

afterEach(() => vi.unstubAllGlobals());

describe('copyText', () => {
  it('uses the Clipboard API when it works, without the fallback', async () => {
    const writeText = vi.fn(async () => {});
    const fallback = vi.fn(() => true);
    expect(await copyText('cite me', { clipboard: { writeText }, fallback })).toBe(true);
    expect(writeText).toHaveBeenCalledWith('cite me');
    expect(fallback).not.toHaveBeenCalled();
  });

  it('falls back when the API is blocked or missing', async () => {
    const blocked = vi.fn(async () => {
      throw new DOMException('Blocked', 'NotAllowedError');
    });
    const fallback = vi.fn(() => true);
    expect(await copyText('x', { clipboard: { writeText: blocked }, fallback })).toBe(true);
    expect(fallback).toHaveBeenCalledWith('x');
    expect(await copyText('y', { clipboard: null, fallback })).toBe(true);
    expect(fallback).toHaveBeenCalledWith('y');
  });

  it('reports false when every method fails, never throwing', async () => {
    const blocked = async () => {
      throw new Error('no');
    };
    const refused = () => false;
    const throws = () => {
      throw new Error('no copy command');
    };
    expect(await copyText('x', { clipboard: { writeText: blocked }, fallback: refused })).toBe(
      false,
    );
    expect(await copyText('x', { fallback: throws })).toBe(false);
    expect(await copyText('x', {})).toBe(false);
  });
});

/** Just enough of a document for the copy command. */
function fakeDocument(copies: boolean | 'throws') {
  const body: unknown[] = [];
  const focus = vi.fn();
  const area = {
    value: '',
    style: {} as Record<string, string>,
    attributes: {} as Record<string, string>,
    setAttribute(k: string, v: string) {
      this.attributes[k] = v;
    },
    select: vi.fn(),
    remove: () => void body.splice(body.indexOf(area), 1),
  };
  let appendedWhenCopied = false;
  const doc = {
    activeElement: { focus },
    body: { append: (el: unknown) => void body.push(el) },
    createElement: vi.fn(() => area),
    execCommand: vi.fn(() => {
      appendedWhenCopied = body.includes(area);
      if (copies === 'throws') throw new Error('unsupported');
      return copies;
    }),
  };
  return {
    doc: doc as unknown as Document,
    area,
    body,
    focus,
    appendedWhenCopied: () => appendedWhenCopied,
  };
}

describe('execCommandCopy', () => {
  it('copies from a read-only, off-screen text area, then removes it and restores focus', () => {
    const fake = fakeDocument(true);
    expect(execCommandCopy(fake.doc, 'Citation text')).toBe(true);
    expect(fake.appendedWhenCopied()).toBe(true);
    expect(fake.area.value).toBe('Citation text');
    expect(fake.area.attributes.readonly).toBe('');
    expect(fake.area.style).toMatchObject({ position: 'fixed', opacity: '0' });
    expect(fake.area.select).toHaveBeenCalled();
    expect(fake.body).toEqual([]);
    expect(fake.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('reports a refused copy, and cleans up when the command throws', () => {
    expect(execCommandCopy(fakeDocument(false).doc, 'x')).toBe(false);
    const thrown = fakeDocument('throws');
    expect(() => execCommandCopy(thrown.doc, 'x')).toThrow('unsupported');
    expect(thrown.body).toEqual([]);
    expect(thrown.focus).toHaveBeenCalled();
  });
});

describe('browserClipboard', () => {
  it("uses the navigator's clipboard when there is one", () => {
    const clipboard = { writeText: async () => {} };
    vi.stubGlobal('navigator', { clipboard });
    expect(browserClipboard().clipboard).toBe(clipboard);
    vi.stubGlobal('navigator', {});
    expect(browserClipboard().clipboard).toBeNull();
  });
});
