<script lang="ts">
  // A tab head's result count (the results region's name, focused after changes that
  // remove the focused result) on its own line under the controls, with an optional note
  // after it ("· Listed under each …"). Pinned heads show it smaller (PinnedHead).
  let {
    id,
    count,
    note,
    noteId,
    noteClass,
  }: {
    id: string;
    /** The count text ('' while loading). */
    count: string;
    note?: string | null;
    noteId: string;
    noteClass: string;
  } = $props();
</script>

<div class="result-status" data-testid="result-status">
  <h3 {id} tabindex="-1">{count}</h3>
  {#if note}<span class={noteClass} id={noteId}>· {note}</span>{/if}
</div>

<style>
  .result-status {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    margin: 0 0 12px;
  }
  .result-status h3 {
    margin: 0;
    font: 700 1.25rem/1.3 var(--font-heading);
    color: var(--color-ink);
  }
  .result-status span {
    color: var(--color-ink-muted);
    font-size: 0.875rem;
  }
</style>
