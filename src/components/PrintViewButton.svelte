<script lang="ts">
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';

  // A reading tab's print action. The page prints the visible tab and the footer's disclaimers.
</script>

<Button size="sm" class="print:hidden" onclick={() => window.print()}>
  <Icon name="print" />Print this view
</Button>
