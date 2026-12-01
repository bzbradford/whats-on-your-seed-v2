<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getApp } from '../lib/context';
  import { allChosen } from '../lib/facets';
  import type { ListFilter } from '../lib/filters';

  // A tag on a product (purpose, signal word, registrant, FRAC code, crop …) that toggles
  // its value(s) as a filter: a toggle button, pressed while its filter is on. The name
  // stays "Filter by …" in both states (aria-pressed carries the state); the tooltip says
  // what a click does. In the List view it is a button, so it doesn't open the dialog.
  // Other filter sets (the Ingredient guide) pass `pressed` and `ontoggle` instead of `field`.
  let {
    field,
    values = [],
    pressed: pressedProp,
    ontoggle,
    label,
    variant = 'badge',
    class: className = '',
    children,
  }: {
    /** An Explore filter (`app.filters`); omit when giving `pressed` and `ontoggle`. */
    field?: ListFilter;
    /** The filter value(s) this tag stands for (a crop family: all of its sites). */
    values?: readonly string[];
    /** Whether the tag's filter is on (instead of reading `app.filters[field]`). */
    pressed?: boolean;
    /** What a click does (instead of toggling `app.filters[field]`). */
    ontoggle?: () => void;
    /** What the tag says, as read out ("Fungicide", "EPA signal: DANGER", "FRAC 4"). */
    label: string;
    /** `badge` keeps the look of the class it is given; `text` looks like plain text. */
    variant?: 'badge' | 'text';
    class?: string;
    children: Snippet;
  } = $props();

  const app = getApp();
  const pressed = $derived(pressedProp ?? (field ? allChosen(app.filters[field], values) : false));
</script>

<button
  type="button"
  class="filter-tag {variant} {className}"
  aria-pressed={pressed}
  aria-label="Filter by {label}"
  title={pressed ? `Remove the ${label} filter` : `Filter by ${label}`}
  onclick={() => (ontoggle ? ontoggle() : field && app.toggleFilter(field, values))}
>
  {@render children()}
</button>

<style>
  /* Undo the legacy button look (size, centring); badges keep their class's border. */
  .filter-tag {
    min-height: 0;
    font: inherit;
    font-weight: inherit;
    line-height: inherit;
    text-align: inherit;
    cursor: pointer;
  }
  .filter-tag.badge {
    font-size: 0.8125rem;
    font-weight: 600;
    line-height: 1.4;
    transition:
      background-color 0.12s,
      border-color 0.12s;
  }
  /* Hover: a slightly darker badge (the legacy button hover would turn every badge green). */
  .filter-tag.badge:hover:not(:disabled) {
    border-color: #6f8f68;
    background: #e6ecdf;
  }
  .filter-tag.badge.danger:hover:not(:disabled) {
    border-color: #a8483f;
    background: #ffe2dc;
  }
  .filter-tag.badge.warning:hover:not(:disabled) {
    border-color: #9a7436;
    background: #ffecc6;
  }
  /* Pressed: a darker, inset badge with a check. */
  .filter-tag.badge[aria-pressed='true'] {
    border-color: var(--green-dark);
    box-shadow: inset 0 1px 3px #23452f40;
    filter: brightness(0.93);
  }
  .filter-tag.badge[aria-pressed='true']::after {
    content: '✓';
    margin-left: 4px;
    font-weight: 700;
  }
  .filter-tag.text {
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
  .filter-tag.text:hover:not(:disabled) {
    background: var(--link-hover);
    text-decoration: underline solid currentColor;
  }
  .filter-tag.text[aria-pressed='true'] {
    background: #dde9d2;
    color: var(--green-dark);
    font-weight: 700;
    text-decoration: none;
    box-shadow: inset 0 0 0 1px #9db592;
  }
  @media print {
    .filter-tag.text {
      text-decoration: none;
    }
    .filter-tag[aria-pressed='true']::after {
      content: none;
    }
  }
  @media (forced-colors: active) {
    .filter-tag[aria-pressed='true'] {
      outline: 2px solid Highlight;
    }
  }
</style>
