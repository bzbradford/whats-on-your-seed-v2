<script lang="ts">
  // A slim line above the header while the tool is in CPN review. Remove the component
  // (and its line in App.svelte) when the tool is published at its permanent address.
</script>

<div class="preview-banner" id="preview-banner">
  <div class="shell">
    <strong>Preview for CPN review.</strong>
    <span>Content and design are still changing.</span>
  </div>
</div>

<style>
  @reference '../app.css';

  .preview-banner {
    background: var(--yellow);
    color: var(--ink);
    font-size: 0.875rem;
    line-height: 1.4;
  }
  .preview-banner .shell {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.5rem;
    padding-block: 0.35rem;
  }
  :global(html[data-view='embed']) .preview-banner {
    display: none;
  }
  @media print {
    .preview-banner {
      display: none;
    }
  }
</style>
