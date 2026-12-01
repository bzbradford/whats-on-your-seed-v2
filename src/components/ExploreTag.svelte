<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getApp } from '../lib/context';
  import type { Filters, ListFilter } from '../lib/filters';
  import { count as plural } from '../lib/format';

  // A tag that opens Explore products with just its filter(s) applied (`app.showProducts`):
  // in the guides with a count ("FRAC 4 · 52"), in the comparison matrix for one value
  // (`field` + `value`). It leaves its tab, so it is a plain button, not a toggle like
  // FilterTag. `badge` looks like Explore's tags (give it their class, e.g. purpose-badge
  // or safety-badge); `text` reads as a link; `subtle` is text with a dotted underline
  // (matrix cells).
  let {
    label,
    patch,
    field,
    value,
    count,
    variant = 'badge',
    class: className = '',
    children,
  }: {
    label: string;
    /** The filters to apply; or `field` + `value` for one value of a list filter. */
    patch?: Partial<Filters>;
    field?: ListFilter;
    value?: string;
    /** Products Explore will show (omit to leave the number out). */
    count?: number;
    variant?: 'badge' | 'text' | 'subtle';
    class?: string;
    children?: Snippet;
  } = $props();

  const app = getApp();
  const filters = $derived(patch ?? (field && value !== undefined ? { [field]: [value] } : {}));
  // Matrix tags read "Explore products with FRAC 4"; guide tags are named by what they show.
  const ariaLabel = $derived(field ? `Explore products with ${label}` : undefined);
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
  aria-label={ariaLabel}
  data-explore={field}
  disabled={count === 0}
  onclick={() => app.showProducts(filters)}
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
    color: var(--ink-soft);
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
    background: var(--link-hover);
    color: var(--green-dark);
  }
  .explore-tag.subtle {
    padding: 0 2px;
    margin: 0 -2px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: inherit;
    text-decoration: underline dotted #8a9b85;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
  }
  .explore-tag.subtle:hover:not(:disabled) {
    background: var(--link-hover);
    text-decoration: underline solid currentColor;
  }
  @media print {
    .explore-tag.subtle {
      text-decoration: none;
    }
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
