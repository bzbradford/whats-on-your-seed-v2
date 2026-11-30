<script lang="ts">
  import { purposeIcon } from '../lib/product-facts';
  import Icon from './Icon.svelte';

  // Legacy `purposeBadge`: icon per EPA purpose (flask for anything else).
  let { purpose }: { purpose: string } = $props();
</script>

<span class="purpose-badge"><Icon name={purposeIcon(purpose)} />{purpose}</span>
