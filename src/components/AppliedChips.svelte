<script lang="ts" generics="C extends { key: unknown; label: string }">
  import { tick, type Snippet } from 'svelte';
  import { chipToFocus } from '../lib/page-dom';

  // The applied-filter chips in a tab's head: each a button that removes its filter.
  // Hidden when there are none (no empty row in the pinned head). Removing one keeps
  // keyboard focus in the row (the chip now in its place, else the last), or on the result
  // count once the row is empty. `trailing` (Reset) follows the chips while there are any.
  let {
    id,
    label,
    chips,
    countId,
    onremove,
    trailing,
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
  } = $props();

  async function remove(chip: C, index: number) {
    onremove(chip);
    await tick();
    const remaining = document.querySelectorAll<HTMLButtonElement>(`#${id} .chip`);
    const next = chipToFocus(index, remaining.length);
    (next === null ? document.getElementById(countId) : remaining[next])?.focus();
  }
</script>

<div {id} class="applied" class:has-chips={chips.length > 0} role="group" aria-label={label}>
  {#each chips as chip, i (JSON.stringify(chip.key))}<button
      type="button"
      class="chip removable"
      aria-label="Remove filter: {chip.label}"
      onclick={() => remove(chip, i)}
    >
      {chip.label}<span aria-hidden="true">×</span>
    </button>{/each}{#if chips.length && trailing}{@render trailing()}{/if}
</div>

<style>
  .applied {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-bottom: 12px;
  }
  @media screen {
    .applied:empty {
      margin: 0;
    }
  }
  .applied {
    display: none;
  }
  .applied.has-chips {
    display: flex;
    margin: 0 0 12px;
  }
  /* Chips are buttons that remove their filter; keep the Oct 19 chip look. */
  .applied .chip.removable {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 4px 10px;
    font-weight: 400;
    color: var(--color-ink-soft);
    background: var(--color-brand-50);
    border: 1px solid var(--color-line-strong);
    border-radius: var(--radius-md);
  }
  .applied .chip.removable:hover {
    background: var(--color-brand-100);
    border-color: var(--color-line-hover);
  }
  .applied .chip.removable span {
    font-size: 1rem;
    line-height: 1;
  }
  @media print {
    .applied .chip.removable span {
      display: none;
    }
  }
</style>
