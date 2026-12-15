<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getApp } from '../lib/context';
  import { allChosen } from '../lib/facets';
  import type { ListFilter } from '../lib/filters';
  import { badge, type BadgeTone } from './ui/variants';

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
    tone,
    size,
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
    /** `badge`: a badge in `tone` (ui/variants.ts); `subtle` reads as text (tags.css). */
    variant?: 'badge' | 'subtle';
    tone?: BadgeTone;
    size?: 'md' | 'sm';
    class?: string;
    children: Snippet;
  } = $props();

  const app = getApp();
  const pressed = $derived(pressedProp ?? (field ? allChosen(app.filters[field], values) : false));
</script>

<button
  type="button"
  class={variant === 'badge'
    ? badge({ tone, size, interactive: true, class: ['tag-button filter-tag badge', className] })
    : ['tag-button', 'filter-tag', variant, className]}
  aria-pressed={pressed}
  aria-label="Filter by {label}"
  title={pressed ? `Remove the ${label} filter` : `Filter by ${label}`}
  onclick={() => (ontoggle ? ontoggle() : field && app.toggleFilter(field, values))}
>
  {@render children()}
</button>

<style>
  /* Pressed: a darker, inset badge with a check. The badge look and hover are `badge`
     (ui/variants.ts); this border colour deliberately outranks the hover border, so a
     pressed tag stays dark under the pointer. */
  .filter-tag.badge[aria-pressed='true'] {
    border-color: var(--color-brand-700);
    box-shadow: var(--shadow-pressed);
    filter: brightness(0.93);
  }
  .filter-tag.badge[aria-pressed='true']::after {
    content: '✓';
    margin-left: 4px;
    font-weight: 700;
  }
  .filter-tag.subtle[aria-pressed='true'] {
    background: var(--color-brand-200);
    color: var(--color-brand-700);
    font-weight: 700;
    text-decoration: none;
    box-shadow: inset 0 0 0 1px var(--color-line-hover);
  }
  @media print {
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
