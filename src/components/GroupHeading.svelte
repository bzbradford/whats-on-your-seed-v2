<script lang="ts">
  // A Group by section heading (both tabs, Cards and List): the group's name, "(continued)"
  // when the section began on an earlier page, and its count. `level` is the heading
  // level (3; trait sub-sections of the guide's List 4). `row`: inside a List view's
  // heading row (the table cell draws the band); otherwise a band over a card grid.
  let {
    id,
    label,
    count,
    continued = false,
    level = 3,
    row = false,
  }: {
    id: string;
    label: string;
    count: string;
    continued?: boolean;
    level?: number;
    row?: boolean;
  } = $props();
</script>

<div class="group-head" class:row>
  <svelte:element this={'h' + level} class="group-heading" {id} tabindex="-1">
    <span class="group-label">
      {label}{#if continued}<span class="continued">&nbsp;(continued)</span>{/if}
    </span><span class="group-count">{count}</span>
  </svelte:element>
</div>

<style>
  .group-head {
    display: flex;
    align-items: center;
    gap: 8px 12px;
    margin: 0 0 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--line);
    background: var(--paper);
  }
  .group-head.row {
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
  }
  .group-heading {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
    margin: 0;
    color: var(--green-dark);
    font: 700 1.375rem/1.3 var(--font-heading);
    overflow-wrap: anywhere;
  }
  .row .group-heading {
    font-size: 1.125rem;
  }
  .row h4.group-heading {
    font-size: 1rem;
  }
  .group-heading:focus {
    outline: none;
  }
  .group-heading:focus-visible {
    outline: 2px solid var(--green);
    outline-offset: 2px;
  }
  .continued {
    color: var(--muted);
    font-weight: 400;
    font-size: 0.8em;
  }
  .group-count {
    color: var(--muted);
    font: 400 0.875rem/1.3 var(--font-body);
  }
  .row .group-count {
    font-size: 0.8125rem;
  }
</style>
