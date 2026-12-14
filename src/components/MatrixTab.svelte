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
  role="tabpanel"
  tabindex="0"
  aria-labelledby="tab-matrix"
  hidden={app.view !== 'matrix'}
>
  <div class="matrix-heading">
    <div>
      <h2 id="matrix-title" tabindex="-1">Seed Treatment Side-by-Side Comparison Matrix</h2>
      <p class="small muted">
        Compare registration, composition, target pests and label specifications for up to {maxWord}
        products.
      </p>
    </div>
  </div>
  <div class="matrix-head" data-testid="matrix-head">
    <ProductPicker />
    <div class="result-heading matrix-toolbar">
      <h3 id="matrix-count">{ps.length} of {MAX_COMPARE} products selected</h3>
      <div class="matrix-toolbar-actions">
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
        {#if ps.length}<button
            id="matrix-clear"
            class="quiet small"
            aria-label="Clear all products from the comparison"
            onclick={() => app.clearComparison()}
          >
            Clear all
          </button>{/if}
      </div>
    </div>
  </div>
  <!-- The reading notes go with the table (the empty state has its own guidance). -->
  <div id="matrix-note" class="matrix-context" hidden={!ps.length}>
    <strong>Before you compare.</strong>
    <ul>
      {#each MATRIX_NOTES as note (note)}<li>{note}</li>{/each}
    </ul>
  </div>
  <div id="matrix-body" style:--matrix-columns={Math.max(ps.length, 1)}>
    {#if !ps.length}
      <div class="empty matrix-empty">
        <h3>Build your side-by-side comparison</h3>
        <p>
          Add up to {maxWord} products to see their registration, active ingredients, FRAC/IRAC groups,
          crops and label details in one table.
        </p>
        <ul class="matrix-steps">
          <li>
            <strong>Search above</strong> by product name, active ingredient, company or EPA number, and
            pick a product from the list.
          </li>
          <li>
            <strong>Or tick Compare</strong> on products in Explore products, then choose Compare products.
          </li>
        </ul>
        {#if suggestions.length}
          <div class="matrix-suggest">
            <span id="matrix-suggest-label">Or start from a common active ingredient:</span>
            <span class="matrix-suggest-list" role="group" aria-labelledby="matrix-suggest-label">
              {#each suggestions as name (name)}<button
                  type="button"
                  class="ingredient-pill"
                  aria-label="Search for {name}"
                  data-suggest={name}
                  onclick={() => suggest(name)}
                >
                  {name}
                </button>{/each}
            </span>
          </div>
        {/if}
        <button data-tab="products" onclick={() => app.goTo('products', true)}>
          <Icon name="seed" />Explore products →
        </button>
      </div>
    {:else}
      {#if ps.length === 1}
        <p class="small muted">One product selected. Add another to compare side by side.</p>
      {/if}
      {#if overflowing}
        <p id="matrix-scroll-help" class="small muted">
          Scroll the table sideways to see every column. With the table focused, the arrow keys
          scroll it.
        </p>
      {/if}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        class="matrix-scroll"
        class:fits={!overflowing}
        role="region"
        aria-label="Selected product comparison"
        aria-describedby={overflowing ? 'matrix-scroll-help' : undefined}
        tabindex={overflowing ? 0 : undefined}
        bind:this={scroller}
      >
        <table class="matrix-table" bind:this={table}>
          <caption>
            Selected products · prepared {fmt(app.today)} · EPA workbook {fmt(
              app.catalog.meta.source_snapshot_date,
            )}
          </caption>
          <thead>
            <tr>
              <th scope="col">Comparison field</th>
              {#each ps as p, i (p.id)}
                <th scope="col" id="matrix-col-{p.id}" class="col-head" abbr={p.name}>
                  <span class="col-top">
                    <button
                      class="col-name"
                      aria-haspopup="dialog"
                      data-detail={p.id}
                      onclick={() => app.openDialog({ kind: 'product', id: p.id })}
                    >
                      {p.name}
                    </button><button
                      class="col-remove"
                      data-matrix-remove={p.id}
                      aria-label="Remove {p.name}, EPA {p.registration_number}, from comparison"
                      title="Remove from comparison"
                      onclick={() => remove(p.id, i)}
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </span>
                  <span class="col-sub">
                    {p.registrant} · <span class="nowrap">EPA {p.registration_number}</span>
                  </span>
                </th>
              {/each}
            </tr>
          </thead>
          {#each sections as section, g (section.title)}
            <tbody>
              <tr class="matrix-section">
                <th id="matrix-section-{g + 1}" colspan={ps.length + 1} scope="rowgroup">
                  {section.title}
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
  /* ---- The Oct 19 matrix: heading, notes, the scrolling table. */
  .result-heading {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 20px 0 14px;
    gap: 12px;
  }
  @media (max-width: 700px) {
    .result-heading {
      align-items: flex-start;
    }
  }
  .matrix-heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20px;
    margin-bottom: 20px;
  }
  .matrix-heading h2 {
    font: 700 32px/1.2 var(--font-heading);
    margin: 0;
    color: var(--color-brand-600);
  }
  .matrix-context {
    border-left: 4px solid var(--color-accent);
    padding: 10px 16px;
    margin: 18px 0;
    background: var(--color-brand-50);
    font-size: 12px;
  }
  .matrix-scroll {
    overflow: auto;
    max-height: 75vh;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
  }
  .matrix-table {
    width: 100%;
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 12px;
    min-width: calc(200px + var(--matrix-columns, 4) * 220px);
  }
  .matrix-table caption {
    text-align: left;
    padding: 12px;
    background: var(--color-surface-tint);
    color: var(--color-ink-muted);
  }
  .matrix-table th,
  .matrix-table td {
    padding: 14px;
    vertical-align: top;
    overflow-wrap: anywhere;
    border-bottom: 1px solid var(--color-line);
    border-right: 1px solid var(--color-line);
  }
  .matrix-table thead th {
    position: sticky;
    top: 0;
    z-index: 3;
    background: var(--color-brand-700);
    color: white;
  }
  .matrix-table tr > th:first-child {
    width: 200px;
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--color-surface-tint);
    text-align: left;
  }
  .matrix-table thead tr > th:first-child {
    z-index: 4;
    background: var(--color-brand-700);
  }
  .matrix-table .matrix-section th {
    background: var(--color-brand-200);
    position: static;
    color: var(--color-brand-700);
    font-size: 14px;
  }
  @media (max-width: 850px) {
    .matrix-heading {
      display: block;
    }
    .matrix-table tr > th:first-child {
      width: 160px;
    }
    .matrix-table {
      min-width: calc(160px + var(--matrix-columns, 4) * 210px);
    }
  }
  @media (max-width: 500px) {
    .matrix-heading h2 {
      font-size: 27px;
    }
    .matrix-table tr > th:first-child {
      width: 135px;
    }
    .matrix-table {
      min-width: calc(135px + var(--matrix-columns, 4) * 210px);
    }
  }
  @media print {
    .matrix-heading h2 {
      font-size: 21pt;
    }
    .matrix-heading {
      display: block;
    }
    #matrix-count {
      display: none !important;
    }
    .matrix-context {
      padding: 7px;
      border: 1px solid var(--color-control);
      font-size: 8pt;
    }
    .matrix-scroll {
      overflow: visible;
      max-height: none;
      border: 0;
    }
    .matrix-table {
      min-width: 0 !important;
      width: 100%;
      font-size: 8pt;
      table-layout: fixed;
    }
    .matrix-table th,
    .matrix-table td {
      position: static !important;
      padding: 6px;
      color: black !important;
      background: var(--color-surface-raised) !important;
    }
    .matrix-table tr > th:first-child {
      width: 17%;
    }
    .matrix-table .matrix-section th {
      border-top: 2px solid black;
    }
    .matrix-table tr {
      break-inside: avoid;
    }
    .matrix-table thead {
      display: table-header-group;
    }
    #matrix-body :global(button) {
      display: none;
    }
  }
  .matrix-context {
    font-size: 0.875rem;
  }
  .result-heading {
    flex-wrap: wrap;
  }
  .matrix-heading > * {
    min-width: 0;
  }
  .matrix-context {
    overflow-wrap: anywhere;
  }
  .matrix-scroll {
    position: relative;
    max-width: 100%;
    overscroll-behavior-inline: contain;
    scrollbar-gutter: stable;
    scroll-padding: 8px;
  }
  .matrix-table {
    font-size: 0.875rem;
  }
  .matrix-table tbody tr:not(.matrix-section):nth-child(odd) td {
    background: var(--color-surface-soft);
  }
  .matrix-table .matrix-section th {
    font-size: 1rem;
  }
  .matrix-table .matrix-section > th:first-child {
    position: static;
    background: var(--color-brand-200);
    width: auto;
  }
  .matrix-scroll {
    scroll-padding-top: 110px;
    scroll-padding-left: 210px;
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
  @media (forced-colors: active) {
    .matrix-table thead th,
    .matrix-table .matrix-section th {
      border-bottom: 2px solid CanvasText;
    }
  }
  @media print {
    #matrix-scroll-help {
      display: none !important;
    }
    .matrix-table {
      font-size: 8pt;
    }
  }
  @media screen {
    .result-heading {
      margin: 23px 0 16px;
    }
    .result-heading h3 {
      font: 700 1.5rem/1.2 var(--font-heading);
      margin: 0;
    }
    .matrix-heading h2 {
      font-size: 2.1rem;
      line-height: 1.2;
      color: var(--color-brand-700);
    }
    .matrix-heading p {
      font-size: 0.9375rem;
      max-width: 670px;
      line-height: 1.65;
    }
    .matrix-heading {
      gap: 24px;
    }
    .matrix-context {
      border-color: var(--color-line-hover);
      background: var(--color-brand-50);
      line-height: 1.7;
      padding: 14px 18px;
      border-radius: 0 var(--radius-md) var(--radius-md) 0;
    }
    .matrix-scroll {
      border-radius: var(--radius-lg);
      border-color: var(--color-line-strong);
      max-height: 75vh;
    }
    .matrix-table {
      font-size: 0.875rem;
    }
    .matrix-table th,
    .matrix-table td {
      padding: 18px 16px;
      line-height: 1.65;
      border-color: var(--color-line);
    }
    .matrix-table thead th,
    .matrix-table thead tr > th:first-child {
      background: var(--color-thead);
    }
    .matrix-table tr > th:first-child {
      background: var(--color-surface-tint);
      font-weight: 600;
    }
    .matrix-table tbody tr:not(.matrix-section):nth-child(odd) td {
      background: var(--color-surface-soft);
    }
    .matrix-table .matrix-section th,
    .matrix-table .matrix-section > th:first-child {
      background: var(--color-brand-200);
      color: var(--color-ink);
      font-size: 0.9375rem;
      font-weight: 700;
      padding: 12px 16px;
      border-bottom: 1px solid var(--color-line-popup);
    }
    .matrix-table tbody:nth-of-type(even) .matrix-section th {
      background: var(--color-cream-strong);
      color: var(--color-cream-ink);
      border-bottom-color: var(--color-cream-line);
    }
    @media (max-width: 700px) {
      .result-heading {
        gap: 12px;
        margin-top: 20px;
      }
      .result-heading h3 {
        font-size: 1.375rem;
      }
      .matrix-heading h2 {
        font-size: 1.875rem;
      }
      .matrix-heading p {
        font-size: 0.875rem;
      }
      .matrix-table th,
      .matrix-table td {
        padding: 14px 12px;
      }
      .matrix-table .matrix-section th {
        font-size: 0.875rem;
      }
      .matrix-context {
        font-size: 0.8125rem;
      }
    }
    @media (max-width: 380px) {
      .result-heading {
        align-items: center;
      }
    }
  }
  @media screen {
    #matrix,
    #matrix-body,
    .matrix-scroll {
      min-width: 0;
      width: 100%;
    }
  }
  /* ---- controls: the picker, then count · Download · Clear (the Explore toolbar row) */
  .matrix-head {
    margin: 0 0 6px;
  }
  .matrix-toolbar {
    margin: 18px 0 14px;
  }
  /* A shorter Download button than Explore's toolbar row. */
  .matrix-toolbar-actions {
    --control-h: 40px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
  }
  /* ---- comparison notes: a short list, not a paragraph */
  #matrix-note {
    margin: 0 0 18px;
  }
  #matrix-note ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(19rem, 100%), 1fr));
    gap: 2px 28px;
    margin: 6px 0 0;
    padding-left: 1.1rem;
  }
  /* ---- empty state */
  .matrix-empty {
    padding: 36px 24px;
  }
  .matrix-empty > p {
    max-width: 38rem;
    margin: 0 auto 12px;
  }
  .matrix-steps {
    display: grid;
    gap: 6px;
    max-width: 38rem;
    margin: 0 auto 18px;
    padding: 0;
    list-style: none;
    font-size: 0.9375rem;
  }
  .matrix-suggest {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 8px;
    margin: 0 auto 20px;
    font-size: 0.875rem;
    color: var(--color-ink-muted);
  }
  .matrix-suggest-list {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
  .matrix-suggest .ingredient-pill {
    min-height: 32px;
    color: var(--color-ink);
  }
  .matrix-empty > button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  /* ---- the table: no inner vertical scrolling; the page scrolls */
  .matrix-scroll {
    max-height: none;
    scrollbar-gutter: auto;
  }
  .matrix-scroll.fits {
    overflow: visible;
  }
  /* Column headers: name (opens the product), remove ×, company · EPA number. */
  .col-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 6px;
  }
  .col-name {
    min-width: 0;
    min-height: 0;
    margin: 0 0 4px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: none;
    color: inherit;
    font: 700 1.25rem/1.2 var(--font-heading);
    text-align: left;
    overflow-wrap: anywhere;
  }
  .col-name:hover:not(:disabled) {
    background: none;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .col-remove {
    flex: none;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    min-height: 28px;
    margin: -2px -4px 0 0;
    padding: 0;
    border: 1px solid rgb(255 255 255 / 40%);
    border-radius: 50%;
    background: transparent;
    color: white;
    font-size: 1.125rem;
    line-height: 1;
  }
  .col-remove:hover:not(:disabled) {
    background: rgb(255 255 255 / 15%);
    border-color: white;
  }
  .col-sub {
    display: block;
    font-size: 0.8125rem;
    font-weight: 400;
    color: var(--color-on-dark-muted);
  }
  .matrix-table :global(:focus-visible) {
    outline-color: currentColor;
  }
  .col-head :global(:focus-visible) {
    outline: 2px solid white;
    outline-offset: 2px;
  }
  /* Row groups: a quiet band with a small heading, not another wall of text. (The row's
     one cell, named as the first child to outrank the section rules above; the even
     sections' band colour above still wins.) */
  .matrix-table .matrix-section > th:first-child {
    padding: 8px 14px;
    background: var(--color-brand-50);
    color: var(--color-brand-700);
    font: 700 0.8125rem/1.3 var(--font-sans);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    border-top: 2px solid var(--color-line-strong);
  }
  .nowrap {
    white-space: nowrap;
  }
  @media screen and (min-width: 701px) {
    /* Fits: natively sticky under the sticky stack. Wider: moved by script. */
    .matrix-table thead th {
      top: auto;
      transform: translateY(var(--matrix-head-y, 0px));
    }
    .matrix-scroll.fits .matrix-table thead th {
      top: calc(var(--tabs-h, 51px) + var(--head-h, 0px));
    }
    .matrix-table tbody :global(*) {
      scroll-margin-top: calc(var(--matrix-thead-h, 0px) + 8px);
    }
  }
  @media screen and (max-width: 700px) {
    /* Phones pin only the tab bar: no vertical sticking (the first column still sticks
       sideways). */
    .matrix-table thead th {
      top: auto;
    }
    .col-name {
      font-size: 1.0625rem;
    }
  }
  @media print {
    .matrix-head {
      display: none;
    }
    .matrix-table thead th {
      transform: none !important;
    }
    /* The print rule above hides every button in the matrix; keep names and tags. */
    #matrix-body .matrix-table :global(button:not(.col-remove)) {
      display: inline !important;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font-weight: inherit;
    }
    .col-sub {
      color: inherit;
    }
  }
</style>
