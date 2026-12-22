<script lang="ts">
  import { purposeIcon, purposeParts } from '../lib/product-facts';
  import FilterTag from './FilterTag.svelte';
  import Icon from './Icon.svelte';
  import Badge from './ui/Badge.svelte';

  // Legacy `purposeBadge`: icon per EPA purpose (flask for anything else). With `filter`
  // (product cards) it is a tag that toggles the purpose filter.
  let { purpose, filter = false }: { purpose: string; filter?: boolean } = $props();
</script>

{#if filter}
  <FilterTag field="purpose" values={purposeParts(purpose)} label={purpose}>
    <Icon name={purposeIcon(purpose)} />{purpose}
  </FilterTag>
{:else}
  <Badge><Icon name={purposeIcon(purpose)} />{purpose}</Badge>
{/if}
