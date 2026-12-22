<script lang="ts">
  import type { Snippet } from 'svelte';
  import { focusById } from '../lib/page-dom';

  // A tab's results (Explore, the Ingredient guide), named by the result count. If the
  // focused control in them disappears when they change (a tag whose filter removed its
  // own card), focus goes to the count instead of being lost.
  let {
    id,
    countId,
    shown,
    children,
  }: {
    id: string;
    /** The result count's id: the region's name, and where focus goes. */
    countId: string;
    /** What the results are drawn from; focus is checked each time it changes. */
    shown: unknown;
    children: Snippet;
  } = $props();

  let el: HTMLElement | undefined = $state();
  let hadFocus = false;
  $effect.pre(() => {
    void shown;
    hadFocus = !!el?.contains(document.activeElement);
  });
  $effect(() => {
    void shown;
    if (hadFocus && !el?.contains(document.activeElement))
      focusById(countId, { preventScroll: true });
  });
</script>

<div {id} role="region" aria-labelledby={countId} bind:this={el}>
  {@render children()}
</div>
