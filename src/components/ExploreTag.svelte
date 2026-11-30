<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getApp } from '../lib/context';
  import type { Filters } from '../lib/filters';
  import { count as plural } from '../lib/format';

  // A tag in the guides that opens Explore products with just its filter(s) applied
  // (`app.showProducts`), e.g. "FRAC 4 · 52". Its name is what it shows; the title (also
  // its accessible description) says where it goes. `badge` looks like Explore's tags
  // (give it their class, e.g. purpose-badge or safety-badge); `text` reads as a link.
  let {
    label,
    patch,
    count,
    variant = 'badge',
    class: className = '',
    children,
  }: {
    label: string;
    patch: Partial<Filters>;
    /** Products Explore will show (omit to leave the number out). */
    count?: number;
    variant?: 'badge' | 'text';
    class?: string;
    children?: Snippet;
  } = $props();

  const app = getApp();
  const title = $derived(
    count === undefined
      ? `Show ${label} in Explore products`
      : `Show ${plural(count, 'product')} (${label}) in Explore products`,
  );
</script>

<button
  type="button"
  class="explore-tag {variant} {className || (variant === 'badge' ? 'plain' : '')}"
  {title}
  disabled={count === 0}
  onclick={() => app.showProducts(patch)}
>
  {#if children}{@render children()}{:else}{label}{/if}{#if count !== undefined}<span class="n">
      · {count.toLocaleString()}
    </span>{/if}
</button>

<style>
  /* Undo the legacy button look (size, centring); badges keep their class's border. */
  .explore-tag {
    min-height: 0;
    font: inherit;
    font-weight: inherit;
    line-height: inherit;
    text-align: inherit;
    cursor: pointer;
  }
  .explore-tag:disabled {
    cursor: default;
    opacity: 0.6;
  }
  .explore-tag.badge {
    font-size: 0.8125rem;
    font-weight: 600;
    line-height: 1.4;
    transition:
      background-color 0.12s,
      border-color 0.12s;
  }
  /* A plain badge (no class given): Explore's purpose-badge look. */
  .explore-tag.plain {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 9px;
    background: #f0f2eb;
    border: 1px solid #d5ddcd;
    border-radius: 5px;
    color: #354936;
  }
  .explore-tag.badge:hover:not(:disabled) {
    border-color: #6f8f68;
    background: #e6ecdf;
  }
  .explore-tag.badge:global(.danger):hover:not(:disabled) {
    border-color: #a8483f;
    background: #ffe2dc;
  }
  .explore-tag.badge:global(.warning):hover:not(:disabled) {
    border-color: #9a7436;
    background: #ffecc6;
  }
  .n {
    margin-left: 0.25em;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    opacity: 0.85;
  }
  .explore-tag.text {
    padding: 0 2px;
    margin: 0 -2px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--green);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
  }
  .explore-tag.text:hover:not(:disabled) {
    background: #edf3df;
    color: var(--green-dark);
  }
  @media print {
    .explore-tag.text {
      color: inherit;
      text-decoration: none;
    }
  }
  @media (forced-colors: active) {
    .explore-tag.badge {
      border: 1px solid ButtonText;
    }
  }
</style>
