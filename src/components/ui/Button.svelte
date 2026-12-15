<script lang="ts">
  // The app's button: one look per variant (variants.ts). Everything else (type,
  // aria-*, data-*, onclick, disabled, id) passes through to the <button>.
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { button, type ButtonVariants } from './variants';

  let {
    variant,
    size,
    class: className,
    type = 'button',
    children,
    ...rest
  }: HTMLButtonAttributes & ButtonVariants & { class?: string; children: Snippet } = $props();
</script>

<button {type} class={button({ variant, size, class: className })} {...rest}>
  {@render children()}
</button>
