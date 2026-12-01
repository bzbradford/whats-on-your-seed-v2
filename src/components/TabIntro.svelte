<script lang="ts">
  import type { Snippet } from 'svelte';

  // A reading tab's header, matching Explore's: title and short intro (section-intro),
  // with the tab's actions (Print this view …) to the right, or below on phones.
  let { title, intro, actions }: { title: string; intro: string; actions?: Snippet } = $props();
</script>

<div class="tab-head">
  <div class="section-intro">
    <h2>{title}</h2>
    <p>{intro}</p>
  </div>
  {#if actions}<div class="tab-actions">{@render actions()}</div>{/if}
</div>

<style>
  .tab-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px 24px;
    margin-bottom: 22px;
  }
  .tab-head .section-intro {
    margin: 0;
  }
  .tab-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .tab-actions > :global(.guide-action) {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding: 8px 14px;
    min-height: 40px;
    font-size: 0.875rem;
  }
  @media screen and (max-width: 700px) {
    .tab-head {
      margin-bottom: 18px;
    }
    .tab-actions {
      width: 100%;
    }
    /* Side by side, half the row each. */
    .tab-actions {
      flex-wrap: nowrap;
    }
    .tab-actions > :global(.guide-action) {
      flex: 0 1 calc(50% - 4px);
      min-width: 0;
      padding-inline: 10px;
      justify-content: center;
      min-height: 44px;
      text-align: center;
      text-wrap: balance;
    }
  }
  @media print {
    .tab-actions {
      display: none !important;
    }
  }
</style>
