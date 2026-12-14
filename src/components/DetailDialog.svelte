<script lang="ts">
  import { tick } from 'svelte';
  import { getApp } from '../lib/context';
  import { fmt } from '../lib/format';
  import { shortIngredientName } from '../lib/ingredient-names';
  import { ref } from '../lib/product-facts';
  import IngredientDetail from './IngredientDetail.svelte';
  import ProductDetail from './ProductDetail.svelte';
  import Button from './ui/Button.svelte';
  import { heading } from './ui/variants';

  const app = getApp();
  let dialog: HTMLDialogElement | undefined = $state();
  let title: HTMLHeadingElement | undefined = $state();

  const product = $derived(
    app.dialog?.kind === 'product'
      ? app.catalog.products.find((p) => p.id === (app.dialog as { id: string }).id)
      : undefined,
  );
  const ingredient = $derived(
    app.dialog?.kind === 'ingredient'
      ? ref(app.catalog.ingredient_reference, { name: app.dialog.name })
      : undefined,
  );

  // A click on the backdrop (outside the dialog box) closes it. Both press and release must
  // be outside, so a text selection dragged out of the dialog doesn't close it.
  let pressedOutside = false;
  const outside = (event: MouseEvent) => {
    if (event.target !== dialog || !dialog) return false;
    const r = dialog.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x < r.left || x > r.right || y < r.top || y > r.bottom;
  };

  // Keep the last content while closed, as legacy did (the closed dialog isn't shown).
  let shown = $state<{ title: string; note: string }>({ title: '', note: '' });

  $effect(() => {
    const content = app.dialog;
    if (!dialog) return;
    if (!content) {
      if (dialog.open) dialog.close();
      return;
    }
    if (product)
      shown = {
        title: product.name,
        note:
          'EPA workbook created ' +
          fmt(product.source_snapshot_date) +
          '. Follow the current product label.',
      };
    else if (ingredient) shown = { title: shortIngredientName(ingredient.name), note: '' };
    else return;
    if (!dialog.open) dialog.showModal();
    void tick().then(() => {
      if (dialog) dialog.scrollTop = 0;
      title?.focus({ preventScroll: true });
    });
  });
</script>

<dialog
  id="dialog"
  aria-labelledby="dialog-title"
  bind:this={dialog}
  onmousedown={(event) => (pressedOutside = outside(event))}
  onclick={(event) => {
    if (pressedOutside && outside(event)) app.closeDialog();
    pressedOutside = false;
  }}
  oncancel={(event) => {
    event.preventDefault();
    app.closeDialog();
  }}
>
  <div
    class="sticky top-0 z-5 flex items-start justify-between gap-5 border-b border-line bg-surface-raised px-7 py-6 print:static print:p-5 phone:p-4.5 [@media(max-height:500px)]:static"
  >
    <h2
      id="dialog-title"
      class={heading({ level: 'title', class: 'm-0 min-w-0 wrap-anywhere' })}
      tabindex="-1"
      bind:this={title}
    >
      {shown.title}
    </h2>
    <Button
      class="min-w-11 shrink-0 print:hidden"
      id="close-dialog"
      aria-label="Close dialog"
      onclick={() => app.closeDialog()}
    >
      ✕
    </Button>
  </div>
  <div class="px-7 py-6.5 print:py-6 phone:p-4.5" id="dialog-body">
    {#if product}
      <ProductDetail p={product} />
    {:else if ingredient}
      <IngredientDetail a={ingredient} />
    {/if}
  </div>
  <div
    class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-7 py-4.5 text-xs/[1.6] phone:p-4.5"
  >
    <span id="dialog-note">{shown.note}</span><Button
      class="print:hidden"
      id="print"
      onclick={() => window.print()}
    >
      Print / Save PDF
    </Button>
    <!-- Printing the dialog leaves out the page footer, so the printout carries this instead. -->
    <p class="m-0 hidden print:mt-[8pt] print:block print:basis-full print:text-[9pt]">
      Educational reference only — not a pesticide label or authorization to use a product. Data may
      be incomplete or out of date; dates describe the source records, not current registration.
      Verify the EPA registration number, current container label, seed-tag instructions and federal
      and state registration before buying, applying or planting. Full disclaimer at the foot of the
      online tool.
    </p>
  </div>
</dialog>

<style>
  /* The dialog box itself, its backdrop and its printout stay CSS (print shows it only while
     open); its head, body and foot are utilities. */
  dialog {
    width: calc(100% - 38px);
    max-width: 1100px;
    max-height: calc(100dvh - 32px);
    padding: 0;
    border: 0;
    border-radius: var(--radius-xl);
    color: var(--color-ink);
    box-shadow: var(--shadow-dialog);
    overflow: auto;
    overscroll-behavior: contain;
  }
  dialog::backdrop {
    background: var(--color-backdrop);
  }
  /* Controls scrolled into view clear the sticky head. */
  dialog :global(:where(a, button, input, select, summary, [tabindex])) {
    scroll-margin-block: 8rem 1rem;
  }
  /* The title takes focus when the dialog opens (for screen readers); show the focus ring
     only for keyboard focus, not when the title is clicked. */
  #dialog-title:focus:not(:focus-visible) {
    outline: none;
  }
  @media (forced-colors: active) {
    dialog {
      border: 1px solid CanvasText;
    }
  }
  @media print {
    dialog[open] {
      display: block;
      position: static;
      width: 100%;
      max-width: none;
      max-height: none;
      border-radius: var(--radius-lg);
      overflow: visible;
      box-shadow: none;
    }
  }
</style>
