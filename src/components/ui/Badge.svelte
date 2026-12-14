<script lang="ts">
  // A fact as a badge (variants.ts `badge`); tags that act are FilterTag / ExploreTag.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { badge, type BadgeVariants } from './variants';

  let {
    tone,
    size,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLSpanElement> &
    Omit<BadgeVariants, 'interactive'> & { class?: string; children: Snippet } = $props();
</script>

<span class={badge({ tone, size, class: className })} {...rest}>{@render children()}</span>
