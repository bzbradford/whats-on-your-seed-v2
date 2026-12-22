<script lang="ts" generics="C extends { key: unknown; label: string }">
  import { tick, type Snippet } from 'svelte';
  import { chipToFocus } from '../lib/page-dom';
  import { badge } from './ui/variants';

  // The applied-filter chips in a tab's head: each a button that removes its filter.
  // Hidden when there are none (no empty row in the pinned head). Removing one keeps
  // keyboard focus in the row (the chip now in its place, else the last), or on the result
  // count once the row is empty. Not printed (PrintHeader lists the filters). `trailing` (Reset) follows the chips while there are any.
  let {
    id,
    label,
    chips,
    countId,
    onremove,
    trailing,
    class: className = '',
  }: {
    id: string;
    /** The group's name ("Applied product filters"). */
    label: string;
    /** The chips to show ([] until the catalog is in). */
    chips: readonly C[];
    /** The result count heading, focused when the last chip goes. */
    countId: string;
    /** Clear the chip's filter (synchronously). */
    onremove: (chip: C) => void;
    trailing?: Snippet;
    /** Classes on the row while it shows (its margins, alignment). */
    class?: string;
  } = $props();

  async function remove(chip: C, index: number) {
    onremove(chip);
    await tick();
    const remaining = document.querySelectorAll<HTMLButtonElement>(`#${id} [data-chip]`);
    const next = chipToFocus(index, remaining.length);
    (next === null ? document.getElementById(countId) : remaining[next])?.focus();
  }
</script>

<div
  {id}
  class={chips.length ? ['mb-3 flex flex-wrap gap-1.75 print:hidden', className] : 'hidden'}
  role="group"
  aria-label={label}
>
  {#each chips as chip, i (JSON.stringify(chip.key))}<button
      type="button"
      data-chip
      class={badge({ tone: 'green', interactive: true, class: 'min-h-8 px-2.5 font-normal' })}
      aria-label="Remove filter: {chip.label}"
      onclick={() => remove(chip, i)}
    >
      {chip.label}<span class="text-base/none" aria-hidden="true">×</span>
    </button>{/each}{#if chips.length && trailing}{@render trailing()}{/if}
</div>
