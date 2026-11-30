<script lang="ts">
  // A slim line above the header while the tool is in CPN review (src/lib/preview.ts).
  import { FEEDBACK_URL, PREVIEW, feedbackHref } from '../lib/preview';

  const href = feedbackHref(FEEDBACK_URL);
  const external = href?.startsWith('https://');
</script>

{#if PREVIEW}
  <div class="preview-banner" id="preview-banner">
    <div class="shell">
      <strong>Preview for CPN review.</strong>
      <span>Content and design are still changing.</span>
      {#if href}<a
          {href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
        >
          Send feedback{#if external}<span class="sr-only"> (opens in a new tab)</span>{/if}
        </a>{/if}
    </div>
  </div>
{/if}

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
  .preview-banner a {
    color: var(--ink);
    font-weight: 700;
    text-decoration: underline;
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
