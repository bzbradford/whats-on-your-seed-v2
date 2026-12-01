<script lang="ts">
  import type { Snippet } from 'svelte';
  import { pinnedHead } from '../lib/sticky';

  // A tab's head (Explore's search + toolbar row, the Ingredient guide's controls): on
  // desktop it pins under the stuck tab bar and turns compact (class `pinned`: controls
  // --control-h 40px, field labels read out only, a smaller result count); phones pin
  // only the tab bar. The sticky-stack rules (sentinel, flowKeeper, --head-h) are in
  // `pinnedHead()` (sticky.ts). The tab styles its own rows, through
  // `:global(.its-class.pinned) .row`.
  let {
    class: className,
    sentinelClass,
    visible,
    children,
  }: {
    /** The head's own class (`results-head`, `ingredient-head`), for the tab's styles. */
    class: string;
    /** The zero-height sentinel's class. */
    sentinelClass: string;
    /** The tab is showing (the head starts or stops publishing --head-h). */
    visible: boolean;
    children: Snippet;
  } = $props();

  let head: HTMLElement | undefined = $state();
  let sentinel: HTMLElement | undefined = $state();
  let pinned = $state(false);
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
<div class="tab-head {className}" class:pinned bind:this={head}>
  {@render children()}
</div>

<style>
  @media screen and (min-width: 701px) {
    .tab-head {
      position: sticky;
      top: var(--tabs-h, 51px);
      z-index: 20;
      background: var(--paper);
    }
    .tab-head.pinned {
      --control-h: 40px;
      box-shadow: 0 8px 10px -10px #233b2d40;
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
