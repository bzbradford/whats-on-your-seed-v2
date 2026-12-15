<script lang="ts">
  // A box with a bar on its left (variants.ts `callout`): caution notices, highlighted
  // facts. `role` (status, note …) and other attributes pass through.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { callout, type CalloutVariants } from './variants';

  let {
    as = 'div',
    tone,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLElement> &
    CalloutVariants & {
      as?: 'div' | 'p' | 'aside' | 'section';
      class?: string;
      children: Snippet;
    } = $props();
</script>

<svelte:element this={as} class={callout({ tone, class: className })} {...rest}>
  {@render children()}
</svelte:element>
