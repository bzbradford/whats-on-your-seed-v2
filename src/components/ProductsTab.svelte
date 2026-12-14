<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { focusById } from '../lib/page-dom';
  import { getApp } from '../lib/context';
  import {
    downloadCsv,
    exportFileNames,
    exportToasts,
    labelLinksCsv,
    resultsCsv,
  } from '../lib/csv';
  import {
    DATE_ERROR,
    PAGE_SIZE,
    distributorCount,
    SORTS,
    appliedFilters,
    clearChip,
    defaultEnd,
    filterOptions,
    PRODUCT_FILTER_CONTROLS,
    productChoices,
    productFilterCount,
    type ListFilter,
  } from '../lib/filters';
  import { revealGroup } from '../lib/group-nav';
  import { sectionPage } from '../lib/grouping';
  import { printCurrentView } from '../lib/print';
  import { groupNote, PRODUCT_GROUPS, sectionCountText } from '../lib/product-groups';
  import { sortOptions } from '../lib/sorts';
  import { PHONE } from '../lib/sticky';
  import AppliedChips from './AppliedChips.svelte';
  import FilterMultiSelect from './FilterMultiSelect.svelte';
  import FiltersButton from './FiltersButton.svelte';
  import GroupHeading from './GroupHeading.svelte';
  import FilterSelect, { type SelectOption } from './FilterSelect.svelte';
  import DownloadMenu from './DownloadMenu.svelte';
  import ProductCard from './ProductCard.svelte';
  import PinnedHead from './PinnedHead.svelte';
  import ProductList from './ProductList.svelte';
  import ResultStatus from './ResultStatus.svelte';
  import SearchBox from './SearchBox.svelte';
  import ViewToggle from './ViewToggle.svelte';

  const app = getApp();

  /** A list filter's options, with their product counts (given the other filters) once the catalog is in. */
  const allOptions = $derived(filterOptions(app.options));
  const choices = (field: ListFilter) =>
    productChoices(
      field,
      allOptions[field],
      app.catalog.ingredient_reference,
      ready ? app.facets[field] : null,
    );
  const SORT_OPTIONS: SelectOption[] = sortOptions(SORTS);
  const GROUP_OPTIONS: SelectOption[] = Object.entries(PRODUCT_GROUPS).map(([value, label]) => ({
    value,
    label,
  }));
  const ready = $derived(app.loadState === 'ready');
  const n = $derived(app.result.products.length);
  const distributors = $derived(ready ? distributorCount(app.catalog, app.filters) : 0);
  const note = $derived(
    ready ? groupNote(app.filters.group, app.result.products.length, app.productSections) : null,
  );

  let resultsEl: HTMLDivElement | undefined = $state();
  let filtersEl: HTMLElement | undefined = $state();

  // ---- live announcements and focus restore (legacy render()) --------------

  $effect(() => {
    if (!ready) return;
    const { invalidDates } = app.result;
    const message =
      app.count +
      (n ? '. Showing ' + app.pageInfo.label : '. Try a broader search or reset your filters.');
    untrack(() => {
      if (invalidDates) {
        app.announcer.announce(DATE_ERROR, true);
        return;
      }
      app.announcer.clearAlert();
      if (app.view === 'products') app.announcer.announce(message);
    });
  });

  // If the focused result control disappears on re-render, focus the result count.
  let resultsHadFocus = false;
  $effect.pre(() => {
    void app.pageProducts;
    void app.result;
    resultsHadFocus = !!resultsEl?.contains(document.activeElement);
  });
  $effect(() => {
    void app.pageProducts;
    void app.result;
    if (resultsHadFocus && !resultsEl?.contains(document.activeElement))
      focusById('count', { preventScroll: true });
  });

  // ---- handlers --------------------------------------------------------------

  /**
   * Phones: the filters fold away behind a Filters button in the toolbar (as on the
   * Ingredient guide) and open below the toolbar, so the panel is rendered there; on wider
   * screens it is the sidebar.
   */
  const phone = new MediaQuery(PHONE, false);
  const filterCount = $derived(
    ready ? productFilterCount(app.filters, defaultEnd(app.catalog)) : 0,
  );

  function setFiltersOpen(open: boolean) {
    app.filtersOpen = open;
    // The class toggles synchronously in legacy; focus after Svelte updates the DOM.
    queueMicrotask(() => focusById(open ? 'filter-title' : 'mobile-filter'));
  }

  function onFiltersKeydown(event: KeyboardEvent) {
    // Oct 19: Escape closes the filter drawer only at mobile widths, where it is a drawer.
    if (event.key === 'Escape' && matchMedia(PHONE).matches && app.filtersOpen) {
      event.preventDefault();
      setFiltersOpen(false);
    }
  }

  // Crossing the phone width moves the panel (and drops the Filters button): keep focus
  // that was in it on the panel's title, or on the Filters button if the panel is folded.
  $effect(() => {
    const query = matchMedia(PHONE);
    const onChange = (event: MediaQueryListEvent) => {
      if (!filtersEl?.contains(document.activeElement)) return;
      void tick().then(() =>
        focusById(event.matches && !app.filtersOpen ? 'mobile-filter' : 'filter-title'),
      );
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  });

  function exportResults() {
    downloadCsv(resultsCsv(app.catalog, app.result.products), exportFileNames.results());
    app.showToast(exportToasts.results(n));
  }

  function exportLabels() {
    if (!n) return;
    downloadCsv(labelLinksCsv(app.result.products), exportFileNames.labels());
    app.showToast(exportToasts.labels(n));
  }

  const chips = $derived(appliedFilters(app.filters, defaultEnd(app.catalog)));

  /**
   * A section heading's ↑ / ↓: the page where that section starts (sections run across
   * pages), then show it and focus its heading.
   */
  async function jumpTo(index: number) {
    const sections = app.productSections;
    const section = sections?.[index];
    if (!sections || !section) return;
    const page = sectionPage(sections, index, PAGE_SIZE);
    if (page !== app.pageInfo.page) {
      app.page = page;
      await tick();
    }
    revealGroup(section.id);
  }

  function goToPage(page: number) {
    app.page = page;
    focusById('count');
  }
</script>

<!-- The filters: the sidebar on wider screens; on phones, a panel under the toolbar. -->
{#snippet filterPanel()}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <aside
    class="filter-panel {app.filtersOpen ? 'open' : ''}"
    id="filters"
    aria-label="Product filters"
    bind:this={filtersEl}
    onkeydown={onFiltersKeydown}
  >
    <div class="filter-title">
      <h2 id="filter-title" tabindex="-1">Refine your search</h2>
      <button
        class="quiet small"
        id="reset"
        aria-label="Reset all product filters and search"
        onclick={() => app.reset()}
      >
        Reset
      </button>
    </div>
    <!-- Deviation (user decision): no state registration filter (legacy details.state-filters). -->
    <div class="filter-body">
      {#each PRODUCT_FILTER_CONTROLS as spec (spec.id)}
        <FilterMultiSelect
          id={spec.id}
          label={spec.label}
          allLabel={spec.all}
          options={choices(spec.field)}
          bind:value={() => app.filters[spec.field], (v) => (app.filters[spec.field] = v as never)}
        />
      {/each}
      <!-- On: `in-use`, the light green of a filter with choices (field-controls.css). -->
      <label class="check distributors" class:in-use={app.filters.hideDistributors}>
        <input
          type="checkbox"
          id="hide-distributors"
          aria-describedby="distributors-help"
          bind:checked={app.filters.hideDistributors}
        /><span>
          Hide distributor products{#if ready}<span class="distributor-count">
              ({distributors.toLocaleString()})
            </span>{/if}
        </span>
      </label>
      <p class="small muted" id="distributors-help">
        Another company’s registered product sold under a distributor’s name (EPA supplemental
        distributor registrations).
      </p>
      <div class="side-note">
        <strong>Seed treatment only.</strong> Stored-grain products are excluded. Crop groups are not
        expanded into unverified uses.
      </div>
    </div>
    <button
      id="apply-filters"
      class="solid mobile-filters"
      onclick={() => {
        app.filtersOpen = false;
        focusById('count');
      }}
    >
      Show results
    </button>
  </aside>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
<section
  id="products"
  role="tabpanel"
  tabindex="0"
  aria-labelledby="tab-products"
  hidden={app.view !== 'products'}
>
  <div class="section-intro">
    <h2>Explore seed treatments</h2>
    <p>
      Start with a product name or a crop. Select <strong>Compare</strong> on any product to build your
      side-by-side view.
    </p>
  </div>
  <div class="workspace" data-testid="workspace">
    {#if !phone.current}{@render filterPanel()}{/if}
    <div>
      <!-- Sticky stack (desktop): the search and toolbar row pin under the tab bar, as one
           compact row while pinned. Phones pin only the tab bar. -->
      <PinnedHead
        class="results-head"
        sentinelClass="head-sentinel"
        testid="results-head"
        visible={app.view === 'products'}
      >
        <!-- One row of controls; then the applied filters; then the result count with any
             grouping note (always shown, pinned too). -->
        <div class="controls-row">
          <div class="toolbar">
            <SearchBox
              id="query"
              label="Search products and ingredients"
              placeholder="Product, ingredient or EPA no."
              sized
              bind:value={app.filters.query}
            />
          </div>
          <div class="result-controls">
            <FilterSelect
              class="control-sort"
              id="sort"
              label="Sort"
              compact
              options={SORT_OPTIONS}
              bind:value={app.filters.sort as string}
            />
            <FilterSelect
              class="control-group"
              id="group"
              label="Group by"
              compact
              clearTo="none"
              minWidth="8rem"
              options={GROUP_OPTIONS}
              bind:value={app.filters.group as string}
            />
            <ViewToggle class="control-view" />
            {#if phone.current}
              <FiltersButton
                id="mobile-filter"
                class="control-filters"
                open={app.filtersOpen}
                count={filterCount}
                controls="filters"
                onclick={() => setFiltersOpen(!app.filtersOpen)}
              />
            {/if}
            <DownloadMenu
              class="control-download"
              triggerId="download-menu"
              iconOnPhone
              canExport={ready && n > 0}
              items={[
                {
                  id: 'export',
                  label: 'Results (CSV)',
                  hint: 'All matching products, with sources',
                  onSelect: exportResults,
                },
                {
                  id: 'export-labels',
                  label: 'Label links (CSV)',
                  hint: 'EPA label PDF or lookup for every match; container and state labels may differ',
                  onSelect: exportLabels,
                  describedby: 'label-help',
                },
              ]}
              print={{
                id: 'print-results',
                label: 'Print this view',
                onSelect: () => printCurrentView(app.view),
              }}
            />
          </div>
        </div>
        {#if phone.current}{@render filterPanel()}{/if}
        <!-- Shown with an invalid date range too: its chip is the way to clear it now that
             the sidebar has no date fields. -->
        <AppliedChips
          id="applied"
          label="Applied product filters"
          chips={ready ? chips : []}
          countId="count"
          onremove={(chip) =>
            (app.filters = clearChip(app.filters, chip.key, defaultEnd(app.catalog)))}
        />
        <ResultStatus
          id="count"
          count={app.loadState === 'unavailable' ? 'No live catalog' : ready ? app.count : ''}
          {note}
          noteId="group-note"
          noteClass="group-note"
        />
      </PinnedHead>
      <div id="results" role="region" aria-labelledby="count" bind:this={resultsEl}>
        {#if app.loadState === 'unavailable'}
          <div class="empty">
            <h3>Source connection required</h3>
            <p class="muted">Connect and validate the EPA source to publish the catalog.</p>
          </div>
        {:else if !ready}
          <!-- loading -->
        {:else if app.result.invalidDates}
          <div class="empty">
            <h3>Start date is after end date.</h3>
            <p>Remove the status-date filter above, or reset the filters.</p>
          </div>
        {:else}
          {#if app.productView === 'list' && app.pageProducts.length}
            <ProductList
              products={app.pageProducts}
              sections={app.pageGroups}
              all={app.productSections ?? []}
              onjump={jumpTo}
            />
          {:else if app.pageGroups?.length}
            {#each app.pageGroups as part (part.section.id)}
              <section class="product-section" aria-labelledby={part.section.id}>
                <GroupHeading
                  id={part.section.id}
                  label={part.section.label}
                  count={sectionCountText(part.section.count)}
                  continued={part.continued}
                  prev={app.productSections?.[part.index - 1]?.label}
                  next={app.productSections?.[part.index + 1]?.label}
                  onjump={(d) => jumpTo(part.index + d)}
                />
                {#each part.items as p (p.id)}<ProductCard product={p} level={4} />{/each}
              </section>
            {/each}
          {:else}
            {#each app.pageProducts as p (p.id)}
              <ProductCard product={p} />
            {:else}
              <div class="empty">
                <h3>No matching products.</h3>
                <p class="muted">Try a broader search or reset your filters.</p>
                <button
                  data-reset
                  onclick={() => {
                    app.reset();
                    focusById('query');
                  }}
                >
                  Reset filters
                </button>
                <!-- Deviation: Oct 19 also pointed at the state-evidence filter, which isn't ported. -->
                <p class="small muted">
                  An empty result does not prove a product is unavailable or unregistered. Check the
                  current label and relevant state authority before use.
                </p>
              </div>
            {/each}
          {/if}
        {/if}
      </div>
      <nav
        id="pager"
        class="pager"
        aria-label="Product result pages"
        hidden={!ready || app.result.invalidDates || !n}
      >
        <button
          id="page-prev"
          disabled={app.pageInfo.page <= 1}
          onclick={() => goToPage(Math.max(1, app.page - 1))}
        >
          ← Previous
        </button><span id="page-label">{ready ? app.pageInfo.label : ''}</span><button
          id="page-next"
          disabled={app.pageInfo.page >= app.pageInfo.pages}
          onclick={() => goToPage(app.page + 1)}
        >
          Next →
        </button>
      </nav>
    </div>
  </div>
</section>

<style>
  /* ---- The Oct 19 layout: filter sidebar beside the results, toolbar, pager. */
  .workspace {
    display: grid;
    grid-template-columns: 255px 1fr;
    gap: 30px;
  }
  .filter-panel {
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
    padding: 19px;
    height: max-content;
  }
  .filter-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 18px;
  }
  .filter-panel h2 {
    font: 700 22px/1.25 var(--font-heading);
    margin: 0;
    color: var(--color-brand-600);
  }
  .check {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 6px 0;
    font-size: 12px;
  }
  .check input {
    accent-color: var(--color-brand-600);
    margin-top: 4px;
    flex: none;
    width: 15px;
    height: 15px;
  }
  .side-note {
    font-size: 11px;
    color: var(--color-ink-muted);
    border-top: 1px solid var(--color-line);
    padding-top: 16px;
    margin-top: 20px;
  }
  .toolbar {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .mobile-filters {
    display: none;
  }
  @media (max-width: 1000px) {
    .workspace {
      grid-template-columns: 220px 1fr;
      gap: 20px;
    }
  }
  @media (max-width: 700px) {
    .workspace {
      display: block;
    }
    .filter-panel {
      margin-bottom: 17px;
      display: none;
    }
    .filter-panel.open {
      display: block;
    }
    .mobile-filters {
      display: inline-block;
    }
    .toolbar {
      flex-wrap: wrap;
    }
  }
  @media print {
    .workspace {
      display: none !important;
    }
  }
  .pager {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin: 20px 0;
  }
  .pager span {
    font-size: 12px;
    color: var(--color-ink-muted);
  }
  .check,
  .side-note,
  .pager span {
    font-size: 0.875rem;
  }
  .toolbar {
    align-items: flex-end;
    flex-wrap: wrap;
  }
  .workspace > * {
    min-width: 0;
  }
  .check {
    min-height: 44px;
    cursor: pointer;
  }
  .check {
    align-items: center;
  }
  .check input {
    width: 22px;
    height: 22px;
    margin: 0;
    flex-shrink: 0;
  }
  .pager {
    flex-wrap: wrap;
  }
  @media (max-width: 700px) {
    .mobile-filters {
      display: inline-block;
      margin: 0 0 16px;
    }
    #apply-filters {
      margin: 20px 0 0;
      width: 100%;
    }
    .toolbar :global(.search) {
      flex-basis: 100%;
    }
  }
  @media (max-width: 420px) {
    .pager span {
      flex-basis: 100%;
      order: 3;
    }
  }
  @media print {
    .mobile-filters {
      display: none !important;
    }
  }
  @media screen {
    .workspace {
      grid-template-columns: 272px minmax(0, 1fr);
      gap: 28px;
    }
    .filter-panel {
      border-radius: var(--radius-lg);
      padding: 20px;
      background: var(--color-surface-raised);
    }
    .filter-title {
      margin: 0 0 16px;
      gap: 8px;
    }
    .filter-panel h2 {
      font-size: 1.5rem;
      color: var(--color-ink);
    }
    .side-note {
      line-height: 1.7;
      font-size: 0.8125rem;
      padding-top: 18px;
    }
    .toolbar {
      gap: 14px;
    }
    @media (max-width: 1100px) {
      .workspace {
        grid-template-columns: 245px minmax(0, 1fr);
        gap: 22px;
      }
    }
    @media (max-width: 700px) {
      .workspace {
        display: block;
      }
      .mobile-filters {
        width: 100%;
        border-color: var(--color-brand-600);
        color: var(--color-brand-700);
        font-weight: 700;
        padding: 12px;
        background: var(--color-brand-50);
        border-radius: var(--radius-md);
        margin-bottom: 20px;
      }
      .mobile-filters:hover:not(:disabled) {
        background: var(--color-brand-700);
        border-color: var(--color-line-hover);
        color: white;
      }
      .filter-panel {
        padding: 20px;
        margin-bottom: 24px;
      }
      .filter-panel h2 {
        font-size: 1.5rem;
      }
    }
  }
  .toolbar {
    flex-wrap: wrap;
  }
  .toolbar :global(.search) {
    flex-basis: 100%;
  }
  /* Print this view: the Oct 19 print CSS hides the whole workspace; print the results. */
  @media print {
    .workspace {
      display: block !important;
    }
    .filter-panel,
    .toolbar,
    .result-controls,
    .pager,
    .mobile-filters {
      display: none !important;
    }
  }

  .result-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px 16px;
  }
  /* Row 1: search, then the view pill, Sort, Group by and Download; labels above, so the
     fields line up at the bottom. */
  .controls-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px 16px;
    margin-bottom: 12px;
  }
  .controls-row .toolbar {
    flex: 1 1 11rem;
    min-width: 0;
    margin: 0;
  }
  /*
   * 4a.3: the filter sidebar stays in view on desktop (scrolling inside itself when it is
   * taller than the window, and clear of the compare tray). On phones it is a panel under
   * the toolbar, opened by the toolbar's Filters button.
   */
  @media screen and (min-width: 701px) {
    /* The pinned search/toolbar row spans only the results column, so the sidebar pins
       beside it, level with the search box (the row's 6px top padding), not below it. */
    /* The title row stays put; the filters scroll beneath it. */
    .filter-panel {
      position: sticky;
      top: calc(var(--tabs-h, 51px) + 6px);
      display: flex;
      flex-direction: column;
      max-height: calc(100vh - var(--tabs-h, 51px) - 18px - var(--comparison-clearance, 0px));
      padding: 0;
      overflow: hidden;
    }
    .filter-panel .filter-title {
      flex: none;
      margin: 0;
      padding: 12px 14px 10px 20px;
      border-bottom: 1px solid var(--color-line);
    }
    .filter-panel .filter-title h2 {
      font-size: 1.25rem;
      white-space: nowrap;
    }
    .filter-body {
      flex: 1 1 auto;
      min-height: 0;
      padding: 16px 20px 20px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    /* Search + toolbar row: pinned under the tab bar (PinnedHead). Contain the last
       child's bottom margin (it escaped this block, but not the pinned flex row), so
       flowKeeper's height measure covers it and pinning can't shrink the page by that
       margin (which made short pages flip between pinned and unpinned). */
    :global(.results-head) {
      display: flow-root;
    }
    :global(.results-head.pinned) {
      padding: 6px 0 4px;
    }
    :global(.results-head.pinned) .controls-row,
    :global(.results-head.pinned) .result-controls {
      align-items: center;
      margin-bottom: 6px;
    }
    :global(.results-head.pinned) .result-controls {
      margin-bottom: 0;
    }
    :global(.results-head.pinned) .controls-row .toolbar {
      flex-basis: 11rem;
    }
    :global(.results-head.pinned) .controls-row ~ :global(.result-status) {
      margin-bottom: 4px;
    }
    :global(.results-head.pinned) .result-controls {
      gap: 10px;
    }
  }
  @media screen and (max-width: 700px) {
    /* Phones: Sort and Group by share the first row; the view pill, Filters (filling the
       rest) and Download (icon only) the second. Laid out by name (the controls'
       classes), not position. */
    .result-controls {
      flex-wrap: wrap;
      width: 100%;
      gap: 10px 8px;
    }
    .result-controls > :global(.control-sort),
    .result-controls > :global(.control-group) {
      flex: 1 1 40%;
      min-width: 0;
    }
    .result-controls > :global(.control-view),
    .result-controls > :global(.control-download) {
      flex: 0 0 auto;
    }
    .result-controls > :global(.control-filters) {
      flex: 1 1 auto;
      justify-content: center;
    }
    /* The filter panel under the toolbar: the filters in two columns. */
    .filter-panel {
      margin: 0 0 12px;
      padding: 12px;
    }
    .filter-panel .filter-title {
      margin-bottom: 10px;
    }
    .filter-panel .filter-title h2 {
      font-size: 1.25rem;
    }
    /* Compact fields, as in the Ingredient guide's filter panel. */
    .filter-body :global(.multi-label) {
      margin-bottom: 4px;
      font-size: 0.875rem;
    }
    .filter-body :global(.multi-trigger) {
      min-height: 40px;
      padding-block: 7px;
      font-size: 0.875rem;
    }
    .filter-body {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: end;
      gap: 10px 12px;
    }
    .filter-body > :not(:global(.multi-field)) {
      grid-column: 1 / -1;
    }
    .filter-panel .filter-body :global(.multi-field) {
      margin: 0;
    }
    #apply-filters {
      margin-top: 16px;
    }
    /* Sort and Group by share a row: let their buttons fill it and shrink. */
    .result-controls :global(.select-field.compact .select-trigger) {
      min-width: 0;
      flex: 1 1 auto;
    }
  }
  /* The panel's title takes focus when it opens: a ring for keyboard users only. */
  #filter-title:focus:not(:focus-visible) {
    outline: none;
  }
  /* Focused controls in a section scroll clear of its stuck heading. */
  .product-section :global(.product *) {
    scroll-margin-top: var(--group-head-h, 0px);
  }
  .product-section + .product-section {
    margin-top: 24px;
  }
  /* Filters: one flat list, no group headings or separators; even spacing. */
  .filter-body :global(.multi-field) {
    margin: 0 0 14px;
  }
  .distributors {
    align-items: flex-start;
    margin: 4px -8px 0;
    padding: 6px 8px;
    border-radius: var(--radius-md);
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .distributors input {
    margin-top: 1px;
  }
  .distributor-count {
    margin-left: 0.3em;
    color: var(--color-ink-muted);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  #distributors-help {
    margin: 2px 0 0;
    font-size: 0.8125rem;
    line-height: 1.5;
  }
  .filter-body .side-note {
    margin-top: 16px;
  }
  /* Applied-filter chips sit in the search/toolbar head, so they stay in view while it is
     pinned. */
  @media screen and (min-width: 701px) {
    :global(.results-head.pinned) .controls-row + :global(.applied.has-chips) {
      margin: 0 0 6px;
    }
  }
</style>
