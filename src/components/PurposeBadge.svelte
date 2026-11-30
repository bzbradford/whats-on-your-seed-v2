<script lang="ts">
  import { purposeIcon } from '../lib/product-facts';
  import FilterTag from './FilterTag.svelte';
  import Icon from './Icon.svelte';

  // Legacy `purposeBadge`: icon per EPA purpose (flask for anything else). With `filter`
  // (product cards) it is a tag that toggles the purpose filter.
  let { purpose, filter = false }: { purpose: string; filter?: boolean } = $props();
</script>

{#if filter}
  <FilterTag field="purpose" values={[purpose]} label={purpose} class="purpose-badge">
    <Icon name={purposeIcon(purpose)} />{purpose}
  </FilterTag>
{:else}
  <span class="purpose-badge"><Icon name={purposeIcon(purpose)} />{purpose}</span>
{/if}
