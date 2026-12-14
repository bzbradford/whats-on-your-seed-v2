<script lang="ts">
  import { tick } from 'svelte';
  import { getApp } from '../lib/context';
  import { fmt } from '../lib/format';
  import { shortIngredientName } from '../lib/ingredient-names';
  import { ref } from '../lib/product-facts';
  import IngredientDetail from './IngredientDetail.svelte';
  import ProductDetail from './ProductDetail.svelte';
  import Button from './ui/Button.svelte';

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
  <div class="dialog-head">
    <h2 id="dialog-title" tabindex="-1" bind:this={title}>{shown.title}</h2>
    <Button
      class="min-w-11 shrink-0 print:hidden"
      id="close-dialog"
      aria-label="Close dialog"
      onclick={() => app.closeDialog()}
    >
      ✕
    </Button>
  </div>
  <div class="dialog-body" id="dialog-body">
    {#if product}
      <ProductDetail p={product} />
    {:else if ingredient}
      <IngredientDetail a={ingredient} />
    {/if}
  </div>
  <div class="dialog-foot">
    <span id="dialog-note">{shown.note}</span><Button
      class="print:hidden"
      id="print"
      onclick={() => window.print()}
    >
      Print / Save PDF
    </Button>
    <!-- Printing the dialog leaves out the page footer, so the printout carries this instead. -->
    <p class="print-notice">
      Educational reference only — not a pesticide label or authorization to use a product. Data may
      be incomplete or out of date; dates describe the source records, not current registration.
      Verify the EPA registration number, current container label, seed-tag instructions and federal
      and state registration before buying, applying or planting. Full disclaimer at the foot of the
      online tool.
    </p>
  </div>
</dialog>

<style>
  dialog {
    border: 0;
    border-radius: var(--radius-lg);
    max-width: 1100px;
    width: calc(100% - 38px);
    padding: 0;
    color: var(--color-ink);
    box-shadow: var(--shadow-dialog);
    max-height: 90vh;
  }
  dialog::backdrop {
    background: var(--color-backdrop);
  }
  dialog .dialog-head {
    padding: 23px 28px;
    border-bottom: 1px solid var(--color-line);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
  }
  dialog h2 {
    margin: 0;
    font: 700 32px/1.25 var(--font-heading);
  }
  dialog .dialog-body {
    padding: 24px 28px;
  }
  dialog .dialog-foot {
    padding: 18px 28px;
    border-top: 1px solid var(--color-line);
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 12px;
  }
  @media (max-width: 700px) {
    .dialog-head h2 {
      font-size: 23px;
    }
    dialog .dialog-body {
      padding: 18px;
    }
    dialog .dialog-head,
    dialog .dialog-foot {
      padding: 17px;
    }
  }
  @media print {
    dialog[open] {
      display: block;
      position: static;
      width: 100%;
      max-width: none;
      max-height: none;
      overflow: visible;
      box-shadow: none;
    }
  }
  .print-notice {
    display: none;
  }
  @media print {
    .print-notice {
      display: block;
      flex-basis: 100%;
      margin: 8pt 0 0;
      font-size: 9pt;
    }
  }
  dialog {
    max-height: calc(100dvh - 32px);
    overflow: auto;
    overscroll-behavior: contain;
  }
  dialog .dialog-head {
    position: sticky;
    top: 0;
    background: var(--color-surface-raised);
    z-index: 5;
    padding: 20px;
    align-items: flex-start;
  }
  dialog h2 {
    font-size: clamp(1.5rem, 3vw, 2rem);
    overflow-wrap: anywhere;
    min-width: 0;
  }
  dialog .dialog-foot {
    flex-wrap: wrap;
    align-items: center;
  }
  dialog :global(:where(a, button, input, select, summary, [tabindex])) {
    scroll-margin-block: 8rem 1rem;
  }
  @media (max-height: 500px) {
    dialog .dialog-head {
      position: static;
    }
  }
  @media (forced-colors: active) {
    dialog {
      border: 1px solid CanvasText;
    }
  }
  @media print {
    dialog .dialog-head {
      position: static;
    }
    dialog {
      max-height: none;
      overflow: visible;
    }
  }
  @media screen {
    dialog {
      border-radius: var(--radius-xl);
    }
    dialog .dialog-head {
      padding: 24px 28px;
    }
    dialog .dialog-body {
      padding: 26px 28px;
    }
    @media (max-width: 700px) {
      dialog .dialog-head,
      dialog .dialog-body {
        padding: 18px;
      }
    }
  }
  /* The title takes focus when the dialog opens (for screen readers); show the legacy focus
     ring only for keyboard focus, not when the title is clicked. */
  #dialog-title:focus:not(:focus-visible) {
    outline: none;
  }
</style>
