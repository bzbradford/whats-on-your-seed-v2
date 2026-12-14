<script lang="ts">
  import { onMount } from 'svelte';
  import { factSheetUrl } from '../lib/assets';
  import { getApp } from '../lib/context';
  import { GUIDE_SECTIONS } from '../lib/doc-sections';
  import DocLayout from './DocLayout.svelte';
  import GuideContent from './GuideContent.svelte';
  import Icon from './Icon.svelte';
  import PrintViewButton from './PrintViewButton.svelte';
  import TabIntro from './TabIntro.svelte';
  import { button } from './ui/variants';

  const app = getApp();
  let pdfUrl = $state('');
  onMount(async () => {
    pdfUrl = await factSheetUrl();
  });
  const ready = $derived(app.loadState === 'ready' && !!app.catalog.education);
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
<section
  id="guide"
  role="tabpanel"
  tabindex="0"
  aria-labelledby="tab-guide"
  hidden={app.view !== 'guide'}
>
  <TabIntro
    title="Compare treatment types."
    intro="Purpose, resistance groups, product hazards, and best management practices."
  >
    {#snippet actions()}
      <a class={button({ size: 'sm' })} href={pdfUrl} download="CPN_Seed_Treatment_Comparison.pdf">
        <Icon name="download" /><span>
          Download <span class="wide-only">comparison </span>fact sheet
        </span>
      </a><PrintViewButton />
    {/snippet}
  </TabIntro>
  <div id="guide-content">
    {#if app.loadState === 'ready'}
      {#if ready}
        <DocLayout tab="guide" sections={GUIDE_SECTIONS} label="Treatment guide sections" {ready}>
          <GuideContent />
        </DocLayout>
      {:else}
        <p>The treatment guide is unavailable in this catalog.</p>
      {/if}
    {/if}
  </div>
</section>

<style>
  /* Phones: the fact sheet and print buttons share a row. */
  @media screen and (max-width: 700px) {
    .wide-only {
      display: none;
    }
  }
</style>
