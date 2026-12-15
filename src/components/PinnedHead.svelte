<script lang="ts">
  import type { Snippet } from 'svelte';
  import { pinnedHead } from '../lib/sticky';

  // A tab's head (Explore's search + toolbar row, the Ingredient guide's controls): on
  // wide screens (`PIN_HEADS`, 960px) it pins under the stuck tab bar and turns compact
  // (class `pinned`: controls --control-h 40px). The sticky-stack rules (sentinel,
  // flowKeeper, --head-h) are in `pinnedHead()` (sticky.ts). Parts of the head (this one
  // included) take their compact look with the `pinned:` variant (app.css): field and
  // search labels read out only, a smaller result count, the tab's own rows.
  let {
    class: className = '',
    testid,
    visible,
    pinned = $bindable(false),
    sentinel = $bindable(),
    children,
  }: {
    /** Classes on the head (layout, its `pinned:` look). */
    class?: string;
    /** The head's test id (`results-head`, `ingredient-head`), for the e2e tests. */
    testid: string;
    /** The tab is showing (the head starts or stops publishing --head-h). */
    visible: boolean;
    /** Whether it is pinned now (read-only for the tab). */
    pinned?: boolean;
    /** The zero-height sentinel above the head (read-only: where the head pins). */
    sentinel?: HTMLElement;
    children: Snippet;
  } = $props();

  let head: HTMLElement | undefined = $state();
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

<div aria-hidden="true" bind:this={sentinel}></div>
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
  }
</style>
