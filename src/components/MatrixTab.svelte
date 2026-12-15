<script lang="ts">
  import { tick } from 'svelte';
  import { focusById } from '../lib/page-dom';
  import { MAX_COMPARE, commonIngredients } from '../lib/compare';
  import { getApp } from '../lib/context';
  import { downloadCsv, exportFileNames, matrixCsv } from '../lib/csv';
  import { fmt, numberWord } from '../lib/format';
  import { MATRIX_NOTES, matrixRows, matrixSections } from '../lib/matrix';
  import { printMatrix } from '../lib/print';
  import { DESKTOP, onScrollFrame, tabsBottom } from '../lib/sticky';
  import Icon from './Icon.svelte';
  import MatrixCellView from './MatrixCellView.svelte';
  import DownloadMenu from './DownloadMenu.svelte';
  import ProductPicker from './ProductPicker.svelte';
  import TabIntro from './TabIntro.svelte';
  import Button from './ui/Button.svelte';
  import Callout from './ui/Callout.svelte';
  import { button, eyebrow, heading, nameLink } from './ui/variants';

  const app = getApp();
  const maxWord = numberWord(MAX_COMPARE);
  const ps = $derived(app.comparison);
  const sections = $derived(matrixSections(matrixRows(app.catalog, app.today)));
  const suggestions = $derived(app.loadState === 'ready' ? commonIngredients(app.catalog, 4) : []);

  /** Row ids are numbered across sections, as in legacy. */
  const rowOffsets = $derived(
    sections.reduce<number[]>(
      (acc, s, i) => [...acc, i ? acc[i - 1] + sections[i - 1].rows.length : 0],
      [],
    ),
  );

  function exportMatrix() {
    if (!ps.length) return;
    downloadCsv(matrixCsv(app.catalog, ps), exportFileNames.matrix());
    app.showToast('Selected products exported with sources and comparison notes.');
  }

  /** Remove a column; keep keyboard focus on the next column's remove button (or the picker). */
  async function remove(id: string, index: number) {
    app.setComparison(id, false);
    await tick();
    const rest = document.querySelectorAll<HTMLButtonElement>('#matrix [data-matrix-remove]');
    (rest[Math.min(index, rest.length - 1)] ?? document.getElementById('matrix-search'))?.focus();
  }

  function suggest(name: string) {
    app.matrixQuery = name;
    focusById('matrix-search');
  }

  // Column headers stay in view under the pinned tab bar on desktop (the sticky stack;
  // phones pin only the tab bar). While the table fits its box, the box doesn't scroll
  // and the header cells are natively sticky. When it is wider (four products on a narrow
  // window), the box scrolls sideways, which makes it the cells' sticky container, so the
  // header is moved down by script instead (--matrix-head-y), within the table.
  let scroller: HTMLDivElement | undefined = $state();
  let table: HTMLTableElement | undefined = $state();
  let overflowing = $state(false);
  $effect(() => {
    if (!scroller || !table) return;
    const box = scroller;
    const grid = table;
    const head = grid.tHead!;
    const desktop = matchMedia(DESKTOP);
    const measure = () => {
      overflowing = grid.offsetWidth > box.clientWidth + 1;
      // Focus and scrollIntoView in the body land below the pinned header (scroll-margin).
      grid.style.setProperty('--matrix-thead-h', head.offsetHeight + 'px');
    };
    const sizes = new ResizeObserver(measure);
    sizes.observe(box);
    sizes.observe(grid);
    measure();
    const stopScroll = onScrollFrame(() => {
      let y = 0;
      if (desktop.matches && grid.offsetParent && box.scrollWidth > box.clientWidth + 1) {
        // Where the header sits unmoved (below the caption), and how far it may go.
        const top = grid.getBoundingClientRect().top + head.offsetTop;
        const room = grid.offsetHeight - head.offsetTop - head.offsetHeight;
        y = Math.max(0, Math.min(tabsBottom() - top, room));
      }
      grid.style.setProperty('--matrix-head-y', y + 'px');
    });
    return () => {
      sizes.disconnect();
      stopScroll();
    };
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
<section
  id="matrix"
  class="w-full min-w-0"
  role="tabpanel"
  tabindex="0"
  aria-labelledby="tab-matrix"
  hidden={app.view !== 'matrix'}
>
  <TabIntro
    title="Seed Treatment Side-by-Side Comparison Matrix"
    titleId="matrix-title"
    focusTitle
    printed
    intro="Compare registration, composition, target pests and label specifications for up to {maxWord} products."
  />
  <div class="mb-1.5 print:hidden" data-testid="matrix-head">
    <ProductPicker />
    <div
      class="mt-4.5 mb-3.5 flex flex-wrap items-center justify-between gap-3 phone:items-start narrow:items-center"
    >
      <h3 id="matrix-count" class={heading({ level: 'sub', tone: 'ink', class: 'm-0' })}>
        {ps.length} of {MAX_COMPARE} products selected
      </h3>
      <!-- A shorter Download button than Explore's toolbar row. -->
      <div class="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 [--control-h:40px]">
        <DownloadMenu
          triggerId="matrix-download"
          canExport={ps.length > 0}
          canPrint={ps.length > 0}
          items={[
            {
              id: 'matrix-export',
              label: 'Comparison (CSV)',
              hint: 'Every row, with sources and comparison notes',
              onSelect: exportMatrix,
            },
          ]}
          print={{
            id: 'matrix-print',
            label: 'Print / Save PDF',
            hint: 'The matrix with every pest list expanded',
            onSelect: printMatrix,
          }}
        />
        {#if ps.length}<Button
            variant="quiet"
            size="sm"
            id="matrix-clear"
            aria-label="Clear all products from the comparison"
            onclick={() => app.clearComparison()}
          >
            Clear all
          </Button>{/if}
      </div>
    </div>
  </div>
  <!-- The reading notes go with the table (the empty state has its own guidance): a short
       list, not a paragraph. -->
  <Callout
    tone="brand"
    id="matrix-note"
    class="mb-4.5 wrap-anywhere print:p-1.75"
    hidden={!ps.length}
  >
    <strong>Before you compare.</strong>
    <ul
      class="mt-1.5 mb-0 grid list-disc grid-cols-[repeat(auto-fit,minmax(min(19rem,100%),1fr))] gap-x-7 gap-y-0.5 pl-4.5"
    >
      {#each MATRIX_NOTES as note (note)}<li>{note}</li>{/each}
    </ul>
  </Callout>
  <div id="matrix-body" class="w-full min-w-0" style:--matrix-columns={Math.max(ps.length, 1)}>
    {#if !ps.length}
      <div class="empty px-6 py-9">
        <h3>Build your side-by-side comparison</h3>
        <p class="mx-auto mt-0 mb-3 max-w-152">
          Add up to {maxWord} products to see their registration, active ingredients, FRAC/IRAC groups,
          crops and label details in one table.
        </p>
        <ul class="mx-auto mt-0 mb-4.5 grid max-w-152 list-none gap-1.5 p-0 text-base">
          <li>
            <strong>Search above</strong> by product name, active ingredient, company or EPA number, and
            pick a product from the list.
          </li>
          <li>
            <strong>Or tick Compare</strong> on products in Explore products, then choose Compare products.
          </li>
        </ul>
        {#if suggestions.length}
          <div
            class="mx-auto mt-0 mb-5 flex flex-wrap items-center justify-center gap-2 text-sm/[1.6] text-ink-muted"
          >
            <span id="matrix-suggest-label">Or start from a common active ingredient:</span>
            <span
              class="inline-flex flex-wrap justify-center gap-1.5"
              role="group"
              aria-labelledby="matrix-suggest-label"
            >
              {#each suggestions as name (name)}<button
                  type="button"
                  class="ingredient-pill min-h-8 text-ink"
                  aria-label="Search for {name}"
                  data-suggest={name}
                  onclick={() => suggest(name)}
                >
                  {name}
                </button>{/each}
            </span>
          </div>
        {/if}
        <Button data-tab="products" onclick={() => app.goTo('products', true)}>
          <Icon name="seed" />Explore products →
        </Button>
      </div>
    {:else}
      {#if ps.length === 1}
        <p class="small muted">One product selected. Add another to compare side by side.</p>
      {/if}
      {#if overflowing}
        <p id="matrix-scroll-help" class="small muted print:hidden">
          Scroll the table sideways to see every column. With the table focused, the arrow keys
          scroll it.
        </p>
      {/if}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        class={[
          'matrix-scroll relative w-full max-w-full min-w-0 overscroll-x-contain',
          'rounded-lg border border-line-strong bg-surface-raised print:border-0',
          !overflowing && 'fits',
        ]}
        role="region"
        aria-label="Selected product comparison"
        aria-describedby={overflowing ? 'matrix-scroll-help' : undefined}
        tabindex={overflowing ? 0 : undefined}
        bind:this={scroller}
      >
        <table class="matrix-table" bind:this={table}>
          <caption class="bg-surface-tint p-3 text-left text-ink-muted">
            Selected products · prepared {fmt(app.today)} · EPA workbook {fmt(
              app.catalog.meta.source_snapshot_date,
            )}
          </caption>
          <thead>
            <tr>
              <th scope="col">Comparison field</th>
              {#each ps as p, i (p.id)}
                <th scope="col" id="matrix-col-{p.id}" class="col-head" abbr={p.name}>
                  <!-- Name (opens the product), remove ×, company · EPA number. -->
                  <span class="flex items-start justify-between gap-1.5">
                    <button
                      class={nameLink({
                        class: heading({
                          level: 'sub',
                          class: 'mb-1 min-w-0 wrap-anywhere text-inherit',
                        }),
                      })}
                      aria-haspopup="dialog"
                      data-detail={p.id}
                      onclick={() => app.openDialog({ kind: 'product', id: p.id })}
                    >
                      {p.name}
                    </button><button
                      class={button({
                        variant: 'onDark',
                        size: 'xs',
                        class:
                          '-mt-0.5 -mr-1 size-8 shrink-0 rounded-full border border-white/40 p-0 text-lg/none not-disabled:hover:border-white',
                      })}
                      data-matrix-remove={p.id}
                      aria-label="Remove {p.name}, EPA {p.registration_number}, from comparison"
                      title="Remove from comparison"
                      onclick={() => remove(p.id, i)}
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </span>
                  <span class="block text-xs font-normal text-on-dark-muted print:text-inherit">
                    {p.registrant} ·
                    <span class="whitespace-nowrap">EPA {p.registration_number}</span>
                  </span>
                </th>
              {/each}
            </tr>
          </thead>
          {#each sections as section, g (section.title)}
            <tbody>
              <tr class="matrix-section">
                <th id="matrix-section-{g + 1}" colspan={ps.length + 1} scope="rowgroup">
                  <span class={eyebrow({ class: 'block text-inherit' })}>{section.title}</span>
                </th>
              </tr>
              {#each section.rows as row, r (row.label)}
                {@const rowId = `matrix-row-${rowOffsets[g] + r + 1}`}
                <tr>
                  <th id={rowId} scope="row">{row.label}</th>
                  {#each ps as p (p.id)}
                    <td headers="matrix-col-{p.id} matrix-section-{g + 1} {rowId}">
                      <MatrixCellView cell={row.get(p)} />
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          {/each}
        </table>
      </div>
    {/if}
  </div>
</section>

<style>
  /* ---- The table. The box scrolls sideways only when the table is wider (no inner
     vertical scrolling; the page scrolls). Scroll padding keeps keyboard scrolling clear of
     the sticky header row and first column. */
  .matrix-scroll {
    overflow: auto;
    scroll-padding: 110px 8px 8px 210px;
  }
  .matrix-scroll.fits {
    overflow: visible;
  }
  @media (max-width: 850px) {
    .matrix-scroll {
      scroll-padding-left: 170px;
    }
  }
  @media (max-width: 700px) {
    .matrix-scroll {
      scroll-padding-left: 145px;
    }
  }
  .matrix-table {
    --first-col: 200px;
    width: 100%;
    min-width: calc(var(--first-col) + var(--matrix-columns, 4) * 220px);
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 0.875rem;
  }
  @media (max-width: 850px) {
    .matrix-table {
      --first-col: 160px;
      min-width: calc(var(--first-col) + var(--matrix-columns, 4) * 210px);
    }
  }
  @media (max-width: 500px) {
    .matrix-table {
      --first-col: 135px;
    }
  }
  .matrix-table th,
  .matrix-table td {
    padding: 18px 16px;
    vertical-align: top;
    overflow-wrap: anywhere;
    line-height: 1.65;
    border-bottom: 1px solid var(--color-line);
    border-right: 1px solid var(--color-line);
  }
  @media screen and (max-width: 700px) {
    .matrix-table th,
    .matrix-table td {
      padding: 14px 12px;
    }
  }
  /* Column headers: sticky (see the script: natively under the sticky stack while the
     table fits, moved by --matrix-head-y while it scrolls sideways; phones pin only the
     tab bar, so no vertical sticking there). */
  .matrix-table thead th {
    position: sticky;
    z-index: 3;
    background: var(--color-thead);
    color: white;
  }
  /* The first column sticks sideways. */
  .matrix-table tr > th:first-child {
    position: sticky;
    left: 0;
    z-index: 1;
    width: var(--first-col);
    background: var(--color-surface-tint);
    text-align: left;
    font-weight: 600;
  }
  .matrix-table thead tr > th:first-child {
    z-index: 4;
    background: var(--color-thead);
  }
  .matrix-table tbody tr:not(.matrix-section):nth-child(odd) td {
    background: var(--color-surface-soft);
  }
  /* Row groups: a quiet band with a small heading (eyebrow), alternating green and cream. */
  .matrix-table .matrix-section > th:first-child {
    position: static;
    width: auto;
    padding: 8px 14px;
    background: var(--color-brand-50);
    color: var(--color-brand-700);
    border-top: 2px solid var(--color-line-strong);
    border-bottom: 1px solid var(--color-line-popup);
  }
  .matrix-table tbody:nth-of-type(even) .matrix-section > th:first-child {
    background: var(--color-cream-strong);
    color: var(--color-cream-ink);
    border-bottom-color: var(--color-cream-line);
  }
  .matrix-table :global(:focus-visible) {
    outline-color: currentColor;
  }
  .col-head :global(:focus-visible) {
    outline: 2px solid white;
    outline-offset: 2px;
  }
  @media screen and (min-width: 701px) {
    .matrix-table thead th {
      transform: translateY(var(--matrix-head-y, 0px));
    }
    .matrix-scroll.fits .matrix-table thead th {
      top: calc(var(--tabs-h, 51px) + var(--head-h, 0px));
    }
    .matrix-table tbody :global(*) {
      scroll-margin-top: calc(var(--matrix-thead-h, 0px) + 8px);
    }
  }
  @media (forced-colors: active) {
    .matrix-table thead th,
    .matrix-table .matrix-section th {
      border-bottom: 2px solid CanvasText;
    }
  }
  @media print {
    .matrix-scroll {
      overflow: visible;
    }
    .matrix-table {
      min-width: 0;
      font-size: 8pt;
    }
    .matrix-table th,
    .matrix-table td {
      position: static !important;
      padding: 6px;
      line-height: inherit;
      color: black !important;
      background: var(--color-surface-raised) !important;
    }
    .matrix-table tr > th:first-child {
      width: 17%;
    }
    .matrix-table tr {
      break-inside: avoid;
    }
    .matrix-table thead {
      display: table-header-group;
    }
    /* No buttons on paper but the table's names and tags (as text). */
    #matrix-body :global(button) {
      display: none;
    }
    #matrix-body .matrix-table :global(button:not([data-matrix-remove])) {
      display: inline !important;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font-weight: inherit;
    }
  }
</style>
