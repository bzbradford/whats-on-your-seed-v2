<script lang="ts">
  import { tick, untrack, type Snippet } from 'svelte';
  import { getApp } from '../lib/context';
  import { activeSection, sectionFromHash, type DocSection } from '../lib/doc-sections';
  import { onScrollFrame, scroller, tabsBottom } from '../lib/sticky';
  import type { View } from '../lib/url-state';

  // A reading tab's layout: an "On this page" table of contents beside the sections
  // (sticky under the tab bar on wide screens, a compact list above them on narrow ones),
  // the current section marked, and `#section` links that open this tab at a section.
  let {
    tab,
    sections,
    label,
    ready,
    children,
  }: {
    tab: View;
    sections: readonly DocSection[];
    /** The navigation landmark's name ("Treatment guide sections"). */
    label: string;
    /** The sections are rendered (the catalog is in). */
    ready: boolean;
    children: Snippet;
  } = $props();

  const app = getApp();
  let current = $state(untrack(() => sections[0]?.id ?? ''));

  // The section being read: the last whose top has passed a line a little below the
  // sticky tab bar (where a jump to a section lands).
  $effect(() => {
    if (app.view !== tab || !ready) return;
    return onScrollFrame(() => {
      const bar = tabsBottom(false);
      const tops = sections.map((s) => ({
        id: s.id,
        top: document.getElementById(s.id)?.getBoundingClientRect().top ?? Infinity,
      }));
      current = activeSection(tops, Math.max(bar, 0) + 96, atPageEnd()) ?? current;
    });
  });

  function atPageEnd(): boolean {
    const el = scroller();
    return (
      el.scrollHeight > el.clientHeight + 4 &&
      el.scrollTop > 0 &&
      el.scrollHeight - el.clientHeight - el.scrollTop < 4
    );
  }

  /** A `#section` of this tab in the URL: show the tab and scroll the section into view. */
  async function followHash() {
    const id = sectionFromHash(globalThis.location?.hash ?? '', sections);
    if (!id) return;
    if (app.view !== tab) await app.goTo(tab);
    await tick();
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
    current = id;
  }

  $effect(() => {
    if (!ready) return;
    untrack(() => void followHash());
    const onHash = () => void followHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  });

  // Leaving the tab drops its #section from the URL, so a reload or a shared link opens
  // the tab now showing rather than this one.
  $effect(() => {
    if (app.view === tab) return;
    untrack(() => {
      if (!sectionFromHash(location.hash, sections)) return;
      try {
        history.replaceState(history.state, '', location.pathname + location.search);
      } catch {
        // history blocked (sandboxed frame): leave the URL as it is
      }
    });
  });
</script>

<div class="doc-layout">
  <nav class="doc-toc" aria-label={label}>
    <p class="toc-title" aria-hidden="true">On this page</p>
    <ol>
      {#each sections as s (s.id)}
        <li>
          <a href="#{s.id}" aria-current={current === s.id ? 'location' : undefined}>{s.title}</a>
        </li>
      {/each}
    </ol>
  </nav>
  <div class="doc-body" data-testid="doc-body">
    {@render children()}
  </div>
</div>

<style>
  .doc-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
  .doc-body {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    align-content: start;
  }
  .toc-title {
    margin: 0 0 8px;
    font:
      700 0.75rem/1.3 var(--font-sans),
      sans-serif;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--color-ink-muted);
  }
  .doc-toc ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .doc-toc li {
    margin: 0;
  }
  .doc-toc a {
    display: block;
    color: var(--color-ink);
    text-decoration: none;
    font-size: 0.875rem;
    line-height: 1.35;
  }
  .doc-toc a:hover {
    color: var(--color-brand-600);
    text-decoration: underline;
  }
  .doc-toc a[aria-current='location'] {
    color: var(--color-brand-700);
    font-weight: 700;
  }

  /* Narrow screens: a compact wrapped list above the sections. */
  @media screen and (max-width: 959px) {
    .doc-toc {
      padding: 12px 14px;
      background: var(--color-surface-raised);
      border: 1px solid var(--color-line);
      border-radius: var(--radius-md);
    }
    .doc-toc ol {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .doc-toc a {
      padding: 5px 10px;
      border: 1px solid var(--color-line-strong);
      border-radius: var(--radius-md);
      background: var(--color-surface-tint);
      font-size: 0.8125rem;
    }
    .doc-toc a[aria-current='location'] {
      font-weight: 400;
    }
  }

  /* Wide screens: the contents in a column beside the sections, sticky below the pinned
     tab bar (the sticky stack: under var(--tabs-h) + var(--head-h)). */
  @media screen and (min-width: 960px) {
    .doc-layout {
      grid-template-columns: 13.5rem minmax(0, 1fr);
      gap: 28px;
      align-items: start;
    }
    .doc-toc {
      position: sticky;
      top: calc(var(--tabs-h, 51px) + var(--head-h, 0px) + 16px);
      max-height: calc(
        100vh - var(--tabs-h, 51px) - var(--head-h, 0px) - 32px - var(--comparison-clearance, 0px)
      );
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 4px 0;
    }
    .doc-toc ol {
      border-left: 2px solid var(--color-line);
    }
    .doc-toc a {
      margin-left: -2px;
      padding: 6px 10px 6px 14px;
      border-left: 2px solid transparent;
    }
    .doc-toc a[aria-current='location'] {
      border-left-color: var(--color-brand-600);
      background: var(--color-brand-50);
    }
  }

  @media print {
    .doc-toc {
      display: none !important;
    }
    .doc-layout {
      display: block;
    }
    .doc-body {
      display: block;
    }
    .doc-body > :global(*) {
      margin-bottom: 14pt;
    }
  }
</style>
