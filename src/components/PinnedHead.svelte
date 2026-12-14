<script lang="ts">
  import type { Snippet } from 'svelte';
  import { pinnedHead } from '../lib/sticky';

  // A tab's head (Explore's search + toolbar row, the Ingredient guide's controls): on
  // wide screens (`PIN_HEADS`, 960px) it pins under the stuck tab bar and turns compact
  // (class `pinned`: controls --control-h 40px, field labels read out only, a smaller
  // result count); narrower windows and phones pin only the tab bar. The sticky-stack rules (sentinel, flowKeeper, --head-h) are in
  // `pinnedHead()` (sticky.ts). The tab styles its own rows, through
  // `:global(.its-class.pinned) .row`.
  let {
    class: className,
    sentinelClass,
    testid,
    visible,
    pinned = $bindable(false),
    children,
  }: {
    /** The head's own class (`results-head`, `ingredient-head`), for the tab's styles. */
    class: string;
    /** The zero-height sentinel's class. */
    sentinelClass: string;
    /** The head's test id (`results-head`, `ingredient-head`), for the e2e tests. */
    testid: string;
    /** The tab is showing (the head starts or stops publishing --head-h). */
    visible: boolean;
    /** Whether it is pinned now (read-only for the tab). */
    pinned?: boolean;
    children: Snippet;
  } = $props();

  let head: HTMLElement | undefined = $state();
  let sentinel: HTMLElement | undefined = $state();
  let control: ReturnType<typeof pinnedHead> | undefined;
  $effect(() => {
    if (!head || !sentinel) return;
    const c = pinnedHead(head, sentinel, (p) => (pinned = p));
    control = c;
    return c.destroy;
  });
  $effect(() => {
    // Leaving or returning to the tab: the head stops or starts counting.
    void visible;
    queueMicrotask(() => control?.update());
  });
</script>

<div class={sentinelClass} aria-hidden="true" bind:this={sentinel}></div>
<div class="tab-head {className}" data-testid={testid} class:pinned bind:this={head}>
  {@render children()}
</div>

<style>
  /* PIN_HEADS (sticky.ts) */
  @media screen and (min-width: 960px) {
    .tab-head {
      position: sticky;
      top: var(--tabs-h, 51px);
      z-index: var(--z-head);
      background: var(--color-surface);
    }
    .tab-head.pinned {
      --control-h: 40px;
      box-shadow: var(--shadow-pinned);
    }
    /* Visually hidden, still read out (as .sr-only): the search and field labels. */
    .tab-head.pinned :global(.search label),
    .tab-head.pinned :global(.field-label) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .tab-head.pinned :global(.result-status h3) {
      font-size: 1rem;
    }
  }
</style>
