<script lang="ts">
  import { getApp } from '../lib/context';
  import { SOURCES_SECTIONS } from '../lib/doc-sections';
  import DataGrid from './DataGrid.svelte';
  import DocLayout from './DocLayout.svelte';
  import PrintViewButton from './PrintViewButton.svelte';
  import TabIntro from './TabIntro.svelte';

  const app = getApp();
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
<section
  id="data"
  role="tabpanel"
  tabindex="0"
  aria-labelledby="tab-data"
  hidden={app.view !== 'data'}
>
  <TabIntro
    title="Information you can trace."
    intro="Every record retains its source. Collection dates and source dates are kept separate."
  >
    {#snippet actions()}<PrintViewButton class="guide-action" />{/snippet}
  </TabIntro>
  <div id="data-grid">
    {#if app.loadState !== 'loading'}
      <DocLayout
        tab="data"
        sections={SOURCES_SECTIONS}
        label="Sources and updates sections"
        ready={app.loadState === 'ready'}
      >
        <DataGrid />
      </DocLayout>
    {/if}
  </div>
</section>
