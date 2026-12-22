<script lang="ts">
  import { MAX_COMPARE } from '../lib/compare';
  import { scroller, stackBottom } from '../lib/sticky';
  import { getApp } from '../lib/context';
  import Button from './ui/Button.svelte';

  const app = getApp();
  const ps = $derived(app.selectedProducts);
  const hidden = $derived(!ps.length || app.view === 'matrix');
  let bar: HTMLDivElement | undefined = $state();

  /** Publish the space the fixed tray takes, so it never covers content: the footer reserves
      it at the page's end, scroll-padding (base.css) for anything scrolled to. */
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
    // Keep the focused control clear of the fixed tray. Not for targets that can't fit between
    // the pinned stack and the tray (a tab panel, <main>): that would throw the page to their end.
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
        const gap = 24;
        if (rect.height + gap > top - stackBottom()) return;
        if (rect.bottom > top - 12 && rect.top < window.innerHeight)
          scroller().scrollBy({ top: rect.bottom - top + gap, behavior: 'instant' });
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
  class="comparebar flex items-center gap-3 rounded-lg bg-brand-900 px-5 py-3.5 text-white shadow-bar print:hidden phone:flex-wrap phone:gap-2 phone:p-3"
  id="comparebar"
  role="region"
  aria-label="Selected products"
  {hidden}
  bind:this={bar}
>
  <div class="min-w-0 flex-1 text-sm/[1.6] phone:basis-full">
    <b id="selected-count" class="mb-0.5 block text-base/[1.6]">
      {ps.length} of {MAX_COMPARE} products selected
    </b><span id="selected-names" class="wrap-anywhere phone:hidden">
      {ps.map((p) => p.name).join(' · ')}
    </span>
  </div>
  <Button
    variant="onDark"
    class="phone:text-sm"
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
  /* Fixed above the page's foot (updateClearance() reads the position, and reserves the
     bar's height as --comparison-clearance); in place on short screens. */
  .comparebar {
    position: fixed;
    bottom: 16px;
    left: 50%;
    z-index: var(--z-bar);
    width: min(850px, calc(100% - 36px));
    transform: translateX(-50%);
  }
  @media (max-width: 700px) {
    .comparebar {
      bottom: 12px;
      width: calc(100% - 24px);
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
</style>
