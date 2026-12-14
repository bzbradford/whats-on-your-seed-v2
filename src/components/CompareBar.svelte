<script lang="ts">
  import { MAX_COMPARE } from '../lib/compare';
  import { scroller } from '../lib/sticky';
  import { getApp } from '../lib/context';
  import Button from './ui/Button.svelte';

  const app = getApp();
  const ps = $derived(app.selectedProducts);
  const hidden = $derived(!ps.length || app.view === 'matrix');
  let bar: HTMLDivElement | undefined = $state();

  /** Reserve page space under the fixed tray so it never covers content. */
  function updateClearance() {
    if (!bar) return;
    const height =
      bar.hidden || getComputedStyle(bar).position !== 'fixed'
        ? 0
        : bar.getBoundingClientRect().height + 32;
    document.documentElement.style.setProperty('--comparison-clearance', height + 'px');
  }

  $effect(() => {
    void hidden;
    void ps;
    requestAnimationFrame(updateClearance);
  });

  $effect(() => {
    if (!bar) return;
    const observer = 'ResizeObserver' in window ? new ResizeObserver(updateClearance) : null;
    observer?.observe(bar);
    window.addEventListener('resize', updateClearance);
    // Keep the focused control clear of the fixed tray.
    const onFocusIn = (event: FocusEvent) =>
      requestAnimationFrame(() => {
        const target = event.target as HTMLElement;
        if (
          !bar ||
          bar.hidden ||
          getComputedStyle(bar).position !== 'fixed' ||
          bar.contains(target) ||
          (document.getElementById('dialog') as HTMLDialogElement | null)?.open
        )
          return;
        const rect = target.getBoundingClientRect();
        const top = bar.getBoundingClientRect().top;
        if (rect.bottom > top - 12 && rect.top < window.innerHeight)
          scroller().scrollBy({ top: rect.bottom - top + 24, behavior: 'instant' });
      });
    document.addEventListener('focusin', onFocusIn);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateClearance);
      document.removeEventListener('focusin', onFocusIn);
    };
  });
</script>

<div
  class="comparebar"
  id="comparebar"
  role="region"
  aria-label="Selected products"
  {hidden}
  bind:this={bar}
>
  <div class="summary">
    <b id="selected-count">{ps.length} of {MAX_COMPARE} products selected</b><span
      id="selected-names"
    >
      {ps.map((p) => p.name).join(' · ')}
    </span>
  </div>
  <Button
    variant="quiet"
    class="text-white not-disabled:hover:bg-dark-hover phone:text-sm"
    id="clear-selected"
    aria-label="Clear all selected products"
    onclick={() => app.clearComparison()}
  >
    Clear
  </Button><Button
    class="border-0 bg-yellow-soft phone:flex-1 phone:text-sm"
    id="compare"
    disabled={!ps.length}
    onclick={() => app.compare()}
  >
    Compare products →
  </Button>
</div>

<style>
  .comparebar {
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);
    width: min(850px, calc(100% - 36px));
    background: var(--color-brand-700);
    color: white;
    box-shadow: var(--shadow-bar);
    border-radius: var(--radius-md);
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 20px;
    z-index: var(--z-bar);
  }
  .comparebar .summary {
    flex: 1;
    font-size: 12px;
  }
  .comparebar b {
    font-size: 14px;
    display: block;
    margin-bottom: 2px;
  }
  @media (max-width: 700px) {
    .comparebar {
      padding: 12px 14px;
      gap: 7px;
    }
    .comparebar .summary span {
      display: none;
    }
  }
  @media print {
    .comparebar {
      display: none !important;
    }
  }
  .comparebar .summary,
  .comparebar b {
    font-size: 0.875rem;
  }
  .comparebar {
    gap: 12px;
    bottom: 16px;
  }
  .comparebar .summary {
    min-width: 0;
  }
  .comparebar .summary span {
    overflow-wrap: anywhere;
  }
  @media (max-width: 700px) {
    .comparebar {
      flex-wrap: wrap;
      gap: 8px;
      width: calc(100% - 24px);
      padding: 12px;
      bottom: 12px;
    }
    .comparebar .summary {
      flex-basis: 100%;
    }
    .comparebar b {
      font-size: 0.875rem;
    }
    .comparebar .summary span {
      display: none;
    }
  }
  @media (max-height: 500px) {
    .comparebar {
      position: static;
      transform: none;
      margin: 16px auto;
    }
  }
  @media (forced-colors: active) {
    .comparebar {
      border: 1px solid CanvasText;
    }
  }
  @media screen {
    .comparebar {
      border-radius: var(--radius-lg);
      background: var(--color-brand-900);
      box-shadow: var(--shadow-bar);
    }
    .comparebar b {
      font-size: 1rem;
    }
    @media (max-width: 700px) {
      .comparebar {
        border-radius: var(--radius-lg);
      }
      .comparebar b {
        font-size: 0.9375rem;
      }
    }
  }
</style>
