<script lang="ts">
  import { sortMark } from '../lib/sorts';
  import HeaderTip from './HeaderTip.svelte';

  // A sortable List column header's button (inside the table's own <th aria-sort>): the
  // label and its sort mark; a click sorts by the column, or reverses it if already
  // sorted by it. With `tip`, the button also opens a short explanation (HeaderTip).
  // Styled by list-table.css (`.sort-button`, `.sort-mark`).
  let {
    label,
    column,
    dir,
    tip,
    onsort,
  }: {
    label: string;
    /** The column's key (`data-sort-column`). */
    column: string;
    /** The column's aria-sort (sets the mark). */
    dir: 'ascending' | 'descending' | 'none';
    tip?: string;
    onsort: () => void;
  } = $props();
</script>

{#snippet text()}{label}<span class="sort-mark" aria-hidden="true">{sortMark(dir)}</span>{/snippet}

{#if tip}
  <HeaderTip {tip} asButton buttonClass="sort-button" dataSortColumn={column} onclick={onsort}>
    {@render text()}
  </HeaderTip>
{:else}
  <button type="button" class="sort-button" data-sort-column={column} onclick={onsort}>
    {@render text()}
  </button>
{/if}
