// Copy text to the clipboard where the browser allows it. In a cross-origin iframe the
// async Clipboard API is often blocked (no `clipboard-write` permission), so this falls
// back to the older copy command on a temporary text area; when both fail the caller
// selects the text and asks the reader to copy it.

export interface ClipboardEnv {
  /** `navigator.clipboard`, when present. */
  clipboard?: Pick<Clipboard, 'writeText'> | null;
  /** The copy-command fallback; returns whether it copied. */
  fallback?: (text: string) => boolean;
}

/** Copy `text`; resolves true when one of the methods reported success. */
export async function copyText(text: string, env: ClipboardEnv): Promise<boolean> {
  if (env.clipboard?.writeText) {
    try {
      await env.clipboard.writeText(text);
      return true;
    } catch {
      // blocked (permissions policy, insecure context) or failed: try the fallback
    }
  }
  try {
    return env.fallback?.(text) ?? false;
  } catch {
    return false;
  }
}

/** The copy command on an off-screen text area (works in many iframes that block the API). */
export function execCommandCopy(doc: Document, text: string): boolean {
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  area.style.opacity = '0';
  const active = doc.activeElement as HTMLElement | null;
  doc.body.append(area);
  try {
    area.select();
    return doc.execCommand('copy');
  } finally {
    area.remove();
    active?.focus({ preventScroll: true });
  }
}

/** The browser's own environment. */
export function browserClipboard(): ClipboardEnv {
  return {
    clipboard: globalThis.navigator?.clipboard ?? null,
    fallback: (text) => execCommandCopy(document, text),
  };
}

/** Select an element's text, so the reader can copy it themselves. */
export function selectText(el: Element): void {
  const selection = globalThis.getSelection?.();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  selection.removeAllRanges();
  selection.addRange(range);
}

export const COPY_MESSAGES = {
  copied: 'Citation copied to the clipboard.',
  blocked:
    'This page can’t copy to your clipboard. The citation is selected: press Ctrl+C (⌘C on a Mac) to copy it.',
};
