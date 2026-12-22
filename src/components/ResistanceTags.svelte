<script lang="ts">
  import type { ResistanceGroup } from '../lib/product-facts';
  import FilterTag from './FilterTag.svelte';

  // A product's FRAC / IRAC codes as text ("FRAC 4, 7 · IRAC 4A"), each code a tag that
  // toggles its filter. Shared by the product card and the List row.
  let { groups }: { groups: ResistanceGroup[] } = $props();
</script>

{#each groups as g, gi (g.field)}{gi ? ' · ' : ''}{g.scheme}
  {#each g.codes as code, ci (code)}<span class="whitespace-nowrap">
      <FilterTag field={g.field} values={[code]} label="{g.scheme} {code}" variant="subtle">
        {code}
      </FilterTag>{ci < g.codes.length - 1 ? ',' : ''}
    </span>{ci < g.codes.length - 1 ? ' ' : ''}{/each}{/each}
