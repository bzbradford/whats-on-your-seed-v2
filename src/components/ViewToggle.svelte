<script lang="ts">
  import { ToggleGroup } from 'bits-ui';
  import { getApp } from '../lib/context';
  import type { ProductView } from '../lib/preferences';

  // Card / List pill (Bits UI ToggleGroup, single choice: items are radios), a segmented
  // pill in the CPN greens, --control-h tall like the toolbar's other controls. Explore's
  // by default; the Ingredient guide passes its own `value` and `onchange`. Not shown on
  // phones, which always show the List (compact cards there).
  let {
    value,
    onchange,
    label = 'Results view',
    class: className = '',
  }: {
    value?: ProductView;
    onchange?: (view: ProductView) => void;
    label?: string;
    /** Classes on the root, for the toolbar's layout. */
    class?: string;
  } = $props();
  const app = getApp();
  const current = $derived(value ?? app.productView);
  const VIEWS: { value: ProductView; label: string }[] = [
    { value: 'cards', label: 'Cards' },
    { value: 'list', label: 'List' },
  ];
</script>

<span class={className}>
  <ToggleGroup.Root
    type="single"
    class="inline-flex h-(--control-h) gap-0.5 rounded-full border border-control bg-surface-raised p-0.75"
    aria-label={label}
    bind:value={
      () => current,
      (next) => {
        // Clicking the active item would clear the choice: ignore it, so the value (read
        // back through the getter) stays on the current view.
        if (next !== 'cards' && next !== 'list') return;
        if (onchange) onchange(next);
        else app.setProductView(next);
      }
    }
  >
    {#each VIEWS as v (v.value)}
      <!-- Phones: narrower, to share a row with Filters and Download. -->
      <ToggleGroup.Item
        value={v.value}
        class="h-full rounded-full px-4 py-1 text-sm font-semibold text-brand-700 not-data-[state=on]:hover:bg-brand-50 data-[state=on]:bg-brand-700 data-[state=on]:text-white phone:px-3"
      >
        {v.label}
      </ToggleGroup.Item>
    {/each}
  </ToggleGroup.Root>
</span>
