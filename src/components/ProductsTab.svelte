<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { focusById } from '../lib/app-state.svelte';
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
    optionLabel,
    type AppliedChip,
    type ListFilter,
  } from '../lib/filters';
  import type { MultiOption } from '../lib/multi-select';
  import { shortSite } from '../lib/format';
  import { revealGroup } from '../lib/group-nav';
  import { sectionPage } from '../lib/grouping';
  import { printCurrentView } from '../lib/print';
  import { groupNote, PRODUCT_GROUPS, sectionCountText } from '../lib/product-groups';
  import { DESKTOP, flowKeeper, onScrollFrame, publishPinnedHeight } from '../lib/sticky';
  import FilterMultiSelect from './FilterMultiSelect.svelte';
  import GroupHeading from './GroupHeading.svelte';
  import FilterSelect, { type SelectOption } from './FilterSelect.svelte';
  import Icon from './Icon.svelte';
  import DownloadMenu from './DownloadMenu.svelte';
  import ProductCard from './ProductCard.svelte';
  import ProductList from './ProductList.svelte';
  import ViewToggle from './ViewToggle.svelte';

  const app = getApp();

  // Sticky stack (desktop): the search and toolbar row pin under the tab bar, as one
  // compact row while pinned. Phones pin only the tab bar.
  let headEl: HTMLElement | undefined = $state();
  let headSentinel: HTMLElement | undefined = $state();
  let headPinned = $state(false);
  $effect(() => {
    if (!headEl || !headSentinel) return;
    const sentinel = headSentinel;
    const desktop = matchMedia(DESKTOP);
    const tabsBottom = () =>
      document.querySelector('.tabs.stuck')?.getBoundingClientRect().bottom ?? 0;
    const stopKeeper = flowKeeper(headEl, 'pinned');
    const height = publishPinnedHeight(headEl, '--head-h', 'pinned', () => desktop.matches);
    headHeight = height;
    const stopScroll = onScrollFrame(
      () =>
        (headPinned =
          desktop.matches &&
          sentinel.offsetParent !== null &&
          sentinel.getBoundingClientRect().top < tabsBottom()),
    );
    return () => {
      stopKeeper();
      height.destroy();
      stopScroll();
    };
  });
  let headHeight: ReturnType<typeof publishPinnedHeight> | undefined;
  $effect(() => {
    // Leaving or returning to the products tab: the head stops or starts counting.
    void app.view;
    queueMicrotask(() => headHeight?.update());
  });

  /** A list filter's options, with their product counts (given the other filters) once the catalog is in. */
  const allOptions = $derived(filterOptions(app.options));
  function choices(field: ListFilter): MultiOption[] {
    return allOptions[field].map((value) => ({
      value,
      label: optionLabel(field, value, app.catalog.ingredient_reference),
      ...(field === 'sites' && { short: shortSite(value) }),
      ...((field === 'frac' || field === 'irac') && { short: value }),
      ...(ready && { count: app.facets[field].get(value) ?? 0 }),
    }));
  }

  /**
   * The sidebar's list filters, most used first (no group headings): id (= URL parameter),
   * label, "All …" text.
   */
  type FilterSpec = { field: ListFilter; id: string; label: string; all: string };
  const FILTERS: FilterSpec[] = [
    { field: 'sites', id: 'crop', label: 'Crop', all: 'All crops' },
    {
      field: 'ingredient',
      id: 'ingredient-filter',
      label: 'Active ingredient',
      all: 'All active ingredients',
    },
    { field: 'purpose', id: 'purpose', label: 'Purpose', all: 'All purposes' },
    { field: 'frac', id: 'frac', label: 'FRAC group (fungicides)', all: 'All FRAC groups' },
    { field: 'irac', id: 'irac', label: 'IRAC group (insecticides)', all: 'All IRAC groups' },
    { field: 'manufacturer', id: 'manufacturer', label: 'Company', all: 'All companies' },
    { field: 'technology', id: 'technology', label: 'Technology', all: 'All technologies' },
    { field: 'signal', id: 'signal', label: 'EPA signal word', all: 'All signal words' },
    { field: 'rup', id: 'rup', label: 'Restricted use', all: 'All products' },
  ];
  const SORT_OPTIONS: SelectOption[] = Object.entries(SORTS).map(([value, sort]) => ({
    value,
    label: sort.label,
  }));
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

  function setFiltersOpen(open: boolean) {
    app.filtersOpen = open;
    // The class toggles synchronously in legacy; focus after Svelte updates the DOM.
    queueMicrotask(() => focusById(open ? 'filter-title' : 'mobile-filter'));
  }

  function onFiltersKeydown(event: KeyboardEvent) {
    // Oct 19: Escape closes the filter drawer only at mobile widths, where it is a drawer.
    if (event.key === 'Escape' && matchMedia('(max-width:700px)').matches && app.filtersOpen) {
      event.preventDefault();
      setFiltersOpen(false);
    }
  }

  $effect(() => {
    const query = matchMedia('(max-width:700px)');
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches && !app.filtersOpen && filtersEl?.contains(document.activeElement))
        focusById('mobile-filter');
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

  /** Clear one applied filter; keep keyboard focus in the chip row (or the result count). */
  async function removeChip(chip: AppliedChip, index: number) {
    app.filters = clearChip(app.filters, chip.key, defaultEnd(app.catalog));
    await tick();
    const remaining = document.querySelectorAll<HTMLButtonElement>('#applied .chip');
    (remaining[Math.min(index, remaining.length - 1)] ?? document.getElementById('count'))?.focus();
  }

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
  <button
    id="mobile-filter"
    class="mobile-filters"
    aria-expanded={app.filtersOpen}
    aria-controls="filters"
    onclick={() => setFiltersOpen(!app.filtersOpen)}
  >
    {app.filtersOpen ? 'Hide filters' : 'Show filters'}
  </button>
  <div class="workspace">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <aside
      class="filter {app.filtersOpen ? 'open' : ''}"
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
        {#each FILTERS as spec (spec.id)}
          <FilterMultiSelect
            id={spec.id}
            label={spec.label}
            allLabel={spec.all}
            options={choices(spec.field)}
            bind:value={
              () => app.filters[spec.field], (v) => (app.filters[spec.field] = v as never)
            }
          />
        {/each}
        <label class="check distributors" class:active={app.filters.hideDistributors}>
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
          <strong>Seed treatment only.</strong> Grain-storage-only products and all deltamethrin products
          are excluded. Crop groups are not expanded into unverified uses.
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
    <div class="results-column">
      <div class="head-sentinel" aria-hidden="true" bind:this={headSentinel}></div>
      <div class="results-head" class:pinned={headPinned} bind:this={headEl}>
        <!-- One row of controls; then the applied filters; then the result count with any
             grouping note (always shown, pinned too). -->
        <div class="controls-row">
          <div class="toolbar">
            <div class="search">
              <label for="query">Search products and ingredients</label><span aria-hidden="true">
                <Icon name="search" />
              </span><input
                id="query"
                type="search"
                placeholder="Search a product, active ingredient, or EPA number…"
                bind:value={app.filters.query}
              />
            </div>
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
              options={GROUP_OPTIONS}
              bind:value={app.filters.group as string}
            />
            <ViewToggle class="control-view" />
            <DownloadMenu
              class="control-download"
              canExport={ready && n > 0}
              onResults={exportResults}
              onLabels={exportLabels}
              onPrint={() => printCurrentView(app.view)}
            />
          </div>
        </div>
        <div
          id="applied"
          class="applied"
          class:has-chips={ready && chips.length > 0}
          role="group"
          aria-label="Applied product filters"
        >
          <!-- Shown with an invalid date range too: its chip is the way to clear it now that
               the sidebar has no date fields. -->
          {#if ready}
            {#each chips as chip, i (JSON.stringify(chip.key))}<button
                type="button"
                class="chip removable"
                aria-label="Remove filter: {chip.label}"
                onclick={() => removeChip(chip, i)}
              >
                {chip.label}<span aria-hidden="true">×</span>
              </button>{/each}
          {/if}
        </div>
        <div class="result-status">
          <h3 id="count" tabindex="-1">
            {app.loadState === 'unavailable' ? 'No live catalog' : ready ? app.count : ''}
          </h3>
          {#if note}<span class="group-note" id="group-note">· {note}</span>{/if}
        </div>
      </div>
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
  /* Print this view: the Oct 19 print CSS hides the whole workspace; print the results. */
  @media print {
    .workspace {
      display: block !important;
    }
    .filter,
    .toolbar,
    .pager,
    .mobile-filters {
      display: none !important;
    }
  }

  /* Applied-filter chips are buttons that remove their filter; keep the Oct 19 chip look. */
  .applied .chip.removable {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 4px 10px;
    font-weight: 400;
    color: #354936;
    background: #edf1e8;
    border: 1px solid #d0dbc7;
    border-radius: 5px;
  }
  .applied .chip.removable:hover {
    background: #e2eadb;
    border-color: #99b59e;
  }
  .applied .chip.removable span {
    font-size: 1rem;
    line-height: 1;
  }
  @media print {
    .applied .chip.removable span {
      display: none;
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
  /* Every control in the row is --control-h tall (44px; 40px pinned); the search icon is
     centred on the box. */
  .controls-row .search input {
    box-sizing: border-box;
    height: var(--control-h, 44px);
    min-height: 0;
    padding-block: 0;
  }
  .controls-row .search > span {
    top: auto;
    bottom: 0;
    display: flex;
    align-items: center;
    height: var(--control-h, 44px);
  }
  /* The result count (and the grouping note) on its own line under the controls. */
  .result-status {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    margin: 0 0 12px;
  }
  .result-status h3 {
    margin: 0;
    font: 700 1.25rem/1.3 var(--font-heading);
    color: var(--ink);
  }
  .group-note {
    color: var(--muted);
    font-size: 0.875rem;
  }
  /*
   * 4a.3: the filter sidebar stays in view on desktop (scrolling inside itself when it is
   * taller than the window, and clear of the compare tray); on phones the "Show filters"
   * button is pinned to the bottom of the screen, above the compare tray.
   */
  @media screen and (min-width: 701px) {
    /* The pinned search/toolbar row spans only the results column, so the sidebar pins
       beside it, level with the search box (the row's 6px top padding), not below it. */
    /* The title row stays put; the filters scroll beneath it. */
    .filter {
      position: sticky;
      top: calc(var(--tabs-h, 51px) + 6px);
      display: flex;
      flex-direction: column;
      max-height: calc(100vh - var(--tabs-h, 51px) - 18px - var(--comparison-clearance, 0px));
      padding: 0;
      overflow: hidden;
    }
    .filter .filter-title {
      flex: none;
      margin: 0;
      padding: 12px 14px 10px 20px;
      border-bottom: 1px solid var(--line);
    }
    .filter .filter-title h2 {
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
    /* Search + toolbar row: pinned under the tab bar. */
    .results-head {
      position: sticky;
      top: var(--tabs-h, 51px);
      z-index: 20;
      background: var(--paper);
      /* Contain the last child's bottom margin (it escaped this block, but not the pinned
         flex row), so flowKeeper's height measure covers it and pinning can't shrink the
         page by that margin (which made short pages flip between pinned and unpinned). */
      display: flow-root;
    }
    .results-head.pinned {
      --control-h: 40px;
      padding: 6px 0 4px;
      box-shadow: 0 8px 10px -10px #233b2d40;
    }
    .results-head.pinned .controls-row,
    .results-head.pinned .result-controls {
      align-items: center;
      margin-bottom: 6px;
    }
    .results-head.pinned .result-controls {
      margin-bottom: 0;
    }
    .results-head.pinned .controls-row .toolbar {
      flex-basis: 11rem;
    }
    .results-head.pinned .result-status {
      margin-bottom: 4px;
    }
    .results-head.pinned .result-status h3 {
      font-size: 1rem;
    }
    .results-head.pinned .toolbar label,
    .results-head.pinned :global(.select-label) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    /* One row with Sort and Group by (pinned or not): narrower fields. */
    .results-head :global(.select-trigger) {
      min-width: 9.5rem;
    }
    .results-head :global(#group) {
      min-width: 8rem;
    }
    .results-head.pinned .result-controls {
      gap: 10px;
    }
  }
  @media screen and (max-width: 700px) {
    /* Focus and scrollIntoView stop above the pinned "Show filters" button (and the
       compare tray under it, when open). */
    :global(html:has(#products:not([hidden]))),
    :global(html[data-view='embed']:has(#products:not([hidden])) body) {
      scroll-padding-bottom: calc(var(--comparison-clearance, 0px) + 80px);
    }
    #mobile-filter {
      position: fixed;
      z-index: 9;
      left: 16px;
      right: 16px;
      bottom: calc(12px + var(--comparison-clearance, 0px));
      width: auto;
      margin: 0;
      background: var(--green-dark);
      border-color: var(--green-dark);
      color: #fff;
      box-shadow: 0 4px 16px #122b3340;
    }
    /* Phones: Sort and Group by share the first row; the view pill and Download share
       the second (pill left, Download right). Laid out by name (the controls' classes),
       not position. */
    .result-controls {
      flex-wrap: wrap;
      width: 100%;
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
    .result-controls > :global(.control-download) {
      margin-left: auto;
    }
    /* Sort and Group by share a row: let their buttons fill it and shrink. */
    .result-controls :global(.select-field.compact .select-trigger) {
      min-width: 0;
      flex: 1 1 auto;
    }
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
    border-radius: 6px;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ink);
  }
  .distributors input {
    margin-top: 1px;
  }
  /* On: the same light green as a filter with choices. */
  .distributors.active {
    background: #e9f2dd;
    box-shadow: inset 3px 0 0 var(--green);
    color: var(--green-dark);
  }
  .distributor-count {
    margin-left: 0.3em;
    color: var(--muted);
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
     pinned. Hidden when there are none (no empty row in the pinned bar). */
  .results-head .applied {
    display: none;
  }
  .results-head .applied.has-chips {
    display: flex;
    margin: 0 0 12px;
  }
  @media screen and (min-width: 701px) {
    .results-head.pinned .applied.has-chips {
      margin: 0 0 6px;
    }
  }
</style>
