<script lang="ts">
  import { getApp } from '../lib/context';
  import { printCurrentView } from '../lib/print';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';

  // Brought forward from the master-era UI ("Print this view"): a reading tab's action.
  const app = getApp();
</script>

<Button size="sm" class="print:hidden" onclick={() => printCurrentView(app.view)}>
  <Icon name="print" />Print this view
</Button>
