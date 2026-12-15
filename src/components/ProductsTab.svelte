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
  import TabIntro from './TabIntro.svelte';
  import ViewToggle from './ViewToggle.svelte';
  import Button from './ui/Button.svelte';
  import { heading } from './ui/variants';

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
  /** Phones always show the List (as compact cards there): Cards and List would look
      nearly the same, so the pill is hidden. The saved choice is kept for wider screens. */
  const listView = $derived(phone.current || app.productView === 'list');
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

  /** Phones: Sort and Group by share the first toolbar row, filling it. */
  const halfRowClass = 'phone:min-w-0 phone:flex-[1_1_40%]';
  /** The panel's notes span both filter columns on phones. */
  const fullRowClass = 'phone:col-span-full';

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

<!-- The filters: the sidebar on wider screens; on phones, a panel under the toolbar
     (two columns of compact fields), opened by the toolbar's Filters button. -->
{#snippet filterPanel()}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <aside
    class={[
      'filter-panel h-max rounded-lg border border-line bg-surface-raised print:hidden',
      'phone:mb-3 phone:p-3',
      !app.filtersOpen && 'phone:hidden',
    ]}
    id="filters"
    aria-label="Product filters"
    bind:this={filtersEl}
    onkeydown={onFiltersKeydown}
  >
    <!-- The title row stays put; on wider screens the filters scroll beneath it. -->
    <div
      class="flex items-center justify-between gap-2 phone:mb-2.5 desktop:flex-none desktop:border-b desktop:border-line desktop:pt-3 desktop:pr-3.5 desktop:pb-2.5 desktop:pl-5"
    >
      <!-- Takes focus when the panel opens: a ring for keyboard users only. -->
      <h2
        id="filter-title"
        tabindex="-1"
        class={heading({
          level: 'sub',
          tone: 'ink',
          class: 'm-0 focus:not-focus-visible:outline-none desktop:whitespace-nowrap',
        })}
      >
        Refine your search
      </h2>
      <Button
        variant="quiet"
        size="sm"
        id="reset"
        aria-label="Reset all product filters and search"
        onclick={() => app.reset()}
      >
        Reset
      </Button>
    </div>
    <!-- Deviation (user decision): no state registration filter (legacy details.state-filters). -->
    <div
      class="phone:grid phone:grid-cols-2 phone:items-end phone:gap-x-3 phone:gap-y-2.5 desktop:min-h-0 desktop:flex-auto desktop:overflow-y-auto desktop:overscroll-contain desktop:px-5 desktop:pt-4 desktop:pb-5"
    >
      {#each PRODUCT_FILTER_CONTROLS as spec (spec.id)}
        <FilterMultiSelect
          id={spec.id}
          label={spec.label}
          allLabel={spec.all}
          compact={phone.current}
          class="desktop:mb-3.5"
          options={choices(spec.field)}
          bind:value={() => app.filters[spec.field], (v) => (app.filters[spec.field] = v as never)}
        />
      {/each}
      <!-- On: `in-use`, the light green of a filter with choices (field-controls.css). -->
      <label
        class={[
          '-mx-2 mt-1 flex min-h-11 cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm/[1.6] font-semibold',
          fullRowClass,
        ]}
        class:in-use={app.filters.hideDistributors}
      >
        <input
          type="checkbox"
          id="hide-distributors"
          class="m-0 mt-px size-5.5 flex-none accent-brand-600"
          aria-describedby="distributors-help"
          bind:checked={app.filters.hideDistributors}
        /><span>
          Hide distributor products{#if ready}<span
              class="ml-1 font-normal text-ink-muted tabular-nums"
            >
              ({distributors.toLocaleString()})
            </span>{/if}
        </span>
      </label>
      <p class={['mt-0.5 mb-0 text-xs/normal text-ink-muted', fullRowClass]} id="distributors-help">
        Another company’s registered product sold under a distributor’s name (EPA supplemental
        distributor registrations).
      </p>
      <div class={['mt-4 border-t border-line pt-4.5 text-sm/[1.6] text-ink-muted', fullRowClass]}>
        <strong>Seed treatment only.</strong> Stored-grain products are excluded. Crop groups are not
        expanded into unverified uses.
      </div>
    </div>
    <!-- Phones only: back from the filter panel to the results. -->
    <Button
      variant="solid"
      id="apply-filters"
      class="mt-4 hidden w-full phone:flex"
      onclick={() => {
        app.filtersOpen = false;
        focusById('count');
      }}
    >
      Show results
    </Button>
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
  <TabIntro title="Explore seed treatments">
    Start with a product name or a crop. Select <strong>Compare</strong> on any product to build your
    side-by-side view.
  </TabIntro>
  <!-- The filter sidebar beside the results; one column on phones and in print. -->
  <div
    class="grid grid-cols-[272px_minmax(0,1fr)] gap-7 *:min-w-0 print:block tablet:grid-cols-[245px_minmax(0,1fr)] tablet:gap-5.5 phone:block"
    data-testid="workspace"
  >
    {#if !phone.current}{@render filterPanel()}{/if}
    <div>
      <!-- Sticky stack (desktop): the search and toolbar row pin under the tab bar, as one
           compact row while pinned. Phones pin only the tab bar. Contained margins
           (flow-root): flowKeeper's height measure covers the last child's, so pinning
           can't shrink the page by it (short pages flipped between pinned and unpinned). -->
      <PinnedHead
        class="desktop:flow-root pinned:pt-1.5 pinned:pb-1"
        testid="results-head"
        visible={app.view === 'products'}
      >
        <!-- One row of controls (labels above, so the fields line up at the bottom); then
             the applied filters; then the result count with any grouping note (always
             shown, pinned too). Phones: Sort and Group by share a row; Filters (filling
             the rest) and Download (icon only) the next; no view pill (always List). -->
        <div
          class="mb-3 flex flex-wrap items-end gap-x-4 gap-y-3 pinned:mb-1.5 pinned:items-center"
        >
          <SearchBox
            id="query"
            label="Search products and ingredients"
            placeholder="Product, ingredient or EPA no."
            sized
            class="flex-[1_1_11rem] print:hidden"
            bind:value={app.filters.query}
          />
          <div
            class="flex flex-wrap items-end gap-x-4 gap-y-2.5 print:hidden phone:w-full phone:gap-x-2 pinned:items-center pinned:gap-2.5"
          >
            <FilterSelect
              class={halfRowClass}
              id="sort"
              label="Sort"
              compact
              options={SORT_OPTIONS}
              bind:value={app.filters.sort as string}
            />
            <FilterSelect
              class={halfRowClass}
              id="group"
              label="Group by"
              compact
              clearTo="none"
              minWidth="8rem"
              options={GROUP_OPTIONS}
              bind:value={app.filters.group as string}
            />
            {#if !phone.current}<ViewToggle />{/if}
            {#if phone.current}
              <FiltersButton
                id="mobile-filter"
                class="phone:flex-auto phone:justify-center"
                open={app.filtersOpen}
                count={filterCount}
                controls="filters"
                onclick={() => setFiltersOpen(!app.filtersOpen)}
              />
            {/if}
            <DownloadMenu
              class="phone:flex-none"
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
             the sidebar has no date fields. In the head, so they stay in view while it is
             pinned. -->
        <AppliedChips
          id="applied"
          label="Applied product filters"
          chips={ready ? chips : []}
          countId="count"
          class="pinned:mb-1.5"
          onremove={(chip) =>
            (app.filters = clearChip(app.filters, chip.key, defaultEnd(app.catalog)))}
        />
        <ResultStatus
          id="count"
          count={app.loadState === 'unavailable' ? 'No live catalog' : ready ? app.count : ''}
          {note}
          noteId="group-note"
          class="pinned:mb-1"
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
          {#if listView && app.pageProducts.length}
            <ProductList
              products={app.pageProducts}
              sections={app.pageGroups}
              all={app.productSections ?? []}
              onjump={jumpTo}
            />
          {:else if app.pageGroups?.length}
            {#each app.pageGroups as part (part.section.id)}
              <section class="not-first:mt-6" aria-labelledby={part.section.id}>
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
                <Button
                  data-reset
                  onclick={() => {
                    app.reset();
                    focusById('query');
                  }}
                >
                  Reset filters
                </Button>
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
        class="my-5 flex flex-wrap items-center justify-between gap-3 print:hidden"
        aria-label="Product result pages"
        hidden={!ready || app.result.invalidDates || !n}
      >
        <Button
          id="page-prev"
          disabled={app.pageInfo.page <= 1}
          onclick={() => goToPage(Math.max(1, app.page - 1))}
        >
          ← Previous
        </Button><span
          id="page-label"
          class="text-sm text-ink-muted small:order-3 small:basis-full"
        >
          {ready ? app.pageInfo.label : ''}
        </span><Button
          id="page-next"
          disabled={app.pageInfo.page >= app.pageInfo.pages}
          onclick={() => goToPage(app.page + 1)}
        >
          Next →
        </Button>
      </nav>
    </div>
  </div>
</section>

<style>
  /* Sticky stack (screen only: print hides the sidebar): from 701px the filter sidebar stays in view, level with the search box
     (the pinned head's 6px top padding), and scrolls inside itself when it is taller than
     the window, clear of the compare tray. On phones it is a panel under the toolbar. */
  @media screen and (min-width: 701px) {
    .filter-panel {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      position: sticky;
      top: calc(var(--tabs-h, 51px) + 6px);
      max-height: calc(100vh - var(--tabs-h, 51px) - 18px - var(--comparison-clearance, 0px));
    }
  }
</style>
