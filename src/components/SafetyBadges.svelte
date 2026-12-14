<script lang="ts">
  import { signalClass, signalKey, signalText } from '../lib/product-facts';
  import type { Product } from '../lib/types';
  import FilterTag from './FilterTag.svelte';
  import Badge from './ui/Badge.svelte';
  import { signalBadgeTone } from './ui/variants';

  // Oct 19 `safetyBadge`: the signal word, plus a badge only when the RUP flag is Yes.
  // With `filter` (product cards) each is a tag that toggles its filter.
  let { product, filter = false }: { product: Product; filter?: boolean } = $props();
  const signal = $derived(`EPA signal: ${signalText(product)}`);
  const RUP = 'Restricted-use flag: Yes';
</script>

{#if filter}
  <FilterTag
    field="signal"
    values={[signalKey(product)]}
    label={signal}
    tone={signalBadgeTone(signalClass(product))}
  >
    {signal}
  </FilterTag>{#if product.safety?.restricted_use === true}<FilterTag
      field="rup"
      values={['yes']}
      label={RUP}
      tone="caution"
    >
      {RUP}
    </FilterTag>{/if}
{:else}
  <Badge tone={signalBadgeTone(signalClass(product))}>
    {signal}
  </Badge>{#if product.safety?.restricted_use === true}<Badge tone="caution">
      {RUP}
    </Badge>{/if}
{/if}
