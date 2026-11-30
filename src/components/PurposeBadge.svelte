<script lang="ts">
  import FilterTag from './FilterTag.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  // Legacy `purposeBadge`: icon per EPA purpose (flask for anything else). With `filter`
  // (product cards) it is a tag that toggles the purpose filter.
  const ICONS: Record<string, IconName> = {
    Fungicide: 'fungus',
    Insecticide: 'bug',
    Nematicide: 'worm',
    Biological: 'seed',
  };
  let { purpose, filter = false }: { purpose: string; filter?: boolean } = $props();
</script>

{#if filter}
  <FilterTag field="purpose" values={[purpose]} label={purpose} class="purpose-badge">
    <Icon name={ICONS[purpose] || 'flask'} />{purpose}
  </FilterTag>
{:else}
  <span class="purpose-badge"><Icon name={ICONS[purpose] || 'flask'} />{purpose}</span>
{/if}
