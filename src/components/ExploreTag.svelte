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
  // (matrix cells). The base, badge hover and `subtle` are shared with FilterTag (tags.css).
  // With a count of 0 it is aria-disabled, not disabled: it stays focusable and hoverable,
  // so its name and title ("Show 0 products …") can still be read; a click does nothing.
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
  class={['tag-button', 'explore-tag', variant, className || (variant === 'badge' && 'plain')]}
  data-testid="explore-tag"
  {title}
  aria-label={ariaLabel}
  data-explore={field}
  aria-disabled={count === 0 ? 'true' : undefined}
  onclick={() => {
    if (count !== 0) app.showProducts(filters);
  }}
>
  {#if children}{@render children()}{:else}{label}{/if}{#if count !== undefined}<span class="n">
      · {count.toLocaleString()}
    </span>{/if}
</button>

<style>
  .explore-tag[aria-disabled='true'] {
    cursor: default;
    opacity: 0.6;
  }
  /* A plain badge (no class given): Explore's purpose-badge look, with the badge hover
     (tags.css), restated because this scoped rule outranks it. */
  .explore-tag.plain:hover:not(:disabled, [aria-disabled='true']) {
    border-color: var(--color-control-hover);
    background: var(--color-brand-100);
  }
  .explore-tag.plain {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 9px;
    background: var(--color-surface-tint);
    border: 1px solid var(--color-line-strong);
    border-radius: var(--radius-md);
    color: var(--color-ink-soft);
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
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-brand-600);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
  }
  .explore-tag.text:hover:not([aria-disabled='true']) {
    background: var(--color-brand-50);
    color: var(--color-brand-700);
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
