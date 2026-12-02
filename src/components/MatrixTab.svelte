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
    color: var(--muted);
  }
  .matrix-suggest-list {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
  .matrix-suggest .ingredient-pill {
    min-height: 32px;
    color: var(--ink);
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
    border-radius: 2px;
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
    border: 1px solid #ffffff66;
    border-radius: 50%;
    background: transparent;
    color: #fff;
    font-size: 1.125rem;
    line-height: 1;
  }
  .col-remove:hover:not(:disabled) {
    background: #ffffff26;
    border-color: #fff;
  }
  .col-sub {
    display: block;
    font-size: 0.8125rem;
    font-weight: 400;
    color: #e3ecd9;
  }
  .matrix-table :global(:focus-visible) {
    outline-color: currentColor;
  }
  .col-head :global(:focus-visible) {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }
  /* Row groups: a quiet band with a small heading, not another wall of text. */
  .matrix-table .matrix-section th {
    padding: 8px 14px;
    background: #eef3e7;
    color: var(--green-dark);
    font: 700 0.8125rem/1.3 var(--font-body);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    border-top: 2px solid #c9d8bd;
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
    /* The legacy print CSS hides every button in the matrix; keep names and tags. */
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
