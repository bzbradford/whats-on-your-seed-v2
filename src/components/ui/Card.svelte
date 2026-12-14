<script lang="ts">
  // A card or panel frame (variants.ts `card`); the caller adds padding and layout.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { card, type CardVariants } from './variants';

  let {
    as = 'div',
    raised,
    selected,
    inset,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLElement> &
    CardVariants & {
      as?: 'div' | 'article' | 'section' | 'aside';
      class?: string;
      children: Snippet;
    } = $props();
</script>

<svelte:element this={as} class={card({ raised, selected, inset, class: className })} {...rest}>
  {@render children()}
</svelte:element>
