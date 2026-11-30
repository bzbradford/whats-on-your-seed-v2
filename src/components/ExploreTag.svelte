<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getApp } from '../lib/context';
  import type { ListFilter } from '../lib/filters';

  // A tag in the comparison matrix (purpose, FRAC/IRAC code, crop site, company, signal
  // word, restricted-use flag) that opens Explore products filtered to just that value
  // (`app.showProducts`). It looks like the Explore tags (FilterTag), but leaves this tab,
  // so it is a plain button rather than a toggle.
  let {
    field,
    value,
    label,
    variant = 'badge',
    class: className = '',
    children,
  }: {
    field: ListFilter;
    value: string;
    /** What the tag stands for, read out ("Fungicide", "FRAC 4", "EPA signal: DANGER"). */
    label: string;
    /** `badge` keeps the look of the class it is given; `text` looks like plain text. */
    variant?: 'badge' | 'text';
    class?: string;
    children: Snippet;
  } = $props();

  const app = getApp();
</script>

<button
  type="button"
  class="explore-tag {variant} {className}"
  data-explore={field}
  aria-label="Explore products with {label}"
  title="Show every product with {label} in Explore products"
  onclick={() => app.showProducts({ [field]: [value] })}
>
  {@render children()}
</button>

<style>
  /* The FilterTag look: undo the legacy button look; badges keep their class's border. */
  .explore-tag {
    min-height: 0;
    font: inherit;
    font-weight: inherit;
    line-height: inherit;
    text-align: inherit;
    cursor: pointer;
  }
  .explore-tag.badge {
    font-size: 0.8125rem;
    font-weight: 600;
    line-height: 1.4;
    transition:
      background-color 0.12s,
      border-color 0.12s;
  }
  .explore-tag.badge:hover:not(:disabled) {
    border-color: #6f8f68;
    background: #e6ecdf;
  }
  .explore-tag.badge.danger:hover:not(:disabled) {
    border-color: #a8483f;
    background: #ffe2dc;
  }
  .explore-tag.badge.warning:hover:not(:disabled) {
    border-color: #9a7436;
    background: #ffecc6;
  }
  .explore-tag.text {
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
  .explore-tag.text:hover:not(:disabled) {
    background: #edf3df;
    text-decoration: underline solid currentColor;
  }
  @media print {
    .explore-tag.text {
      text-decoration: none;
    }
  }
</style>
