<script lang="ts">
  import { twMerge } from 'tailwind-merge';
  import { heading } from './ui/variants';

  // A tab head's result count (the results region's name, focused after changes that
  // remove the focused result) on its own line under the controls, with an optional note
  // after it ("· Listed under each …"). Smaller in a pinned head.
  let {
    id,
    count,
    note,
    noteId,
    class: className = '',
  }: {
    id: string;
    /** The count text ('' while loading). */
    count: string;
    note?: string | null;
    noteId: string;
    /** Classes on the row (merged last: its margins). */
    class?: string;
  } = $props();
</script>

<div
  class={twMerge('mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5', className)}
  data-testid="result-status"
>
  <h3
    {id}
    tabindex="-1"
    class={heading({ level: 'sub', tone: 'ink', class: 'm-0 pinned:text-base/tight' })}
  >
    {count}
  </h3>
  {#if note}<span class="text-sm text-ink-muted" id={noteId}>· {note}</span>{/if}
</div>
