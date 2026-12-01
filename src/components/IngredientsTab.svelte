<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { focusById } from '../lib/app-state.svelte';
  import { getApp } from '../lib/context';
  import { downloadCsv } from '../lib/csv';
  import { shortSite } from '../lib/format';
  import {
    INGREDIENT_GROUPS,
    INGREDIENT_SORTS,
    appliedIngredientFilters,
    chemicalGroup,
    clearIngredientChip,
    groupIngredients,
    ingredientCountText,
    ingredientCsv,
    ingredientExportFileName,
    ingredientExportToast,
    ingredientFilterCount,
    ingredientOptionLabel,
    type IngredientChip,
    type IngredientFilter,
  } from '../lib/ingredients';
  import type { MultiOption } from '../lib/multi-select';
  import { revealGroup } from '../lib/group-nav';
  import { printCurrentView } from '../lib/print';
  import { DESKTOP, flowKeeper, onScrollFrame, publishPinnedHeight } from '../lib/sticky';
  import DownloadMenu from './DownloadMenu.svelte';
  import FilterMultiSelect from './FilterMultiSelect.svelte';
  import FilterSelect, { type SelectOption } from './FilterSelect.svelte';
  import GroupHeading from './GroupHeading.svelte';
  import Icon from './Icon.svelte';
  import IngredientCard from './IngredientCard.svelte';
  import IngredientList from './IngredientList.svelte';
  import ViewToggle from './ViewToggle.svelte';

  // Ingredient guide (PLAN 4e, 4i): a compact filter bar instead of Explore's sidebar
  // (seven filters over ~190 ingredients; the cards keep the full width), folded away
  // behind a Filters button (with the number of filters in use) at every width; the
  // applied-filter chips stay in view. The search, count, view controls and filters form
  // one head that pins under the tab bar on desktop, as Explore's search row does; phones
  // pin only the tab bar.
  const app = getApp();
  const ready = $derived(app.loadState === 'ready');
  const rows = $derived(ready ? app.ingredientResult.entries : []);
  const n = $derived(rows.length);
  const visible = $derived(app.view === 'ingredients');

  type FilterSpec = { field: IngredientFilter; id: string; label: string; all: string };
  const FILTERS: FilterSpec[] = [
    { field: 'purpose', id: 'ig-purpose', label: 'Purpose', all: 'All purposes' },
    { field: 'frac', id: 'ig-frac', label: 'FRAC group', all: 'All FRAC groups' },
    { field: 'irac', id: 'ig-irac', label: 'IRAC group', all: 'All IRAC groups' },
    { field: 'chemistry', id: 'ig-chem', label: 'Chemical group', all: 'All chemical groups' },
    { field: 'type', id: 'ig-type', label: 'Type', all: 'All types' },
    { field: 'sites', id: 'ig-crop', label: 'Crop', all: 'All crops' },
    { field: 'review', id: 'ig-review', label: 'Classification', all: 'All ingredients' },
  ];
  const SORT_OPTIONS: SelectOption[] = Object.entries(INGREDIENT_SORTS).map(([value, sort]) => ({
    value,
    label: sort.label,
  }));
  const GROUP_OPTIONS: SelectOption[] = Object.entries(INGREDIENT_GROUPS).map(([value, label]) => ({
    value,
    label,
  }));
  /** Sections of the guide (one unlabelled section when not grouped); the List also
      sub-groups plant-incorporated protectants by trait protein, the Cards don't. */
  const groups = $derived(
    groupIngredients(rows, app.ingredientFilters.group, {
      reference: app.catalog.ingredient_reference,
      traits: app.ingredientView === 'list',
    }),
  );
  const grouped = $derived(app.ingredientFilters.group !== 'none');

  /** A filter's options with their ingredient counts (given the other filters). */
  function choices(field: IngredientFilter): MultiOption[] {
    return app.ingredientOptions[field].map((value) => ({
      value,
      label: ingredientOptionLabel(app.catalog, field, value),
      ...(field === 'sites' && { short: shortSite(value) }),
      ...(field === 'chemistry' && { short: chemicalGroup(value) }),
      ...((field === 'frac' || field === 'irac') && { short: value }),
      ...(ready && { count: app.ingredientFacets[field].get(value) ?? 0 }),
    }));
  }

  // ---- sticky head (desktop) -------------------------------------------------

  let headEl: HTMLElement | undefined = $state();
  let headSentinel: HTMLElement | undefined = $state();
  let headPinned = $state(false);
  let headHeight: ReturnType<typeof publishPinnedHeight> | undefined;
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
  $effect(() => {
    // Leaving or returning to this tab: the head stops or starts counting.
    void app.view;
    queueMicrotask(() => headHeight?.update());
  });

  // ---- announcements and focus -----------------------------------------------

  // Legacy renderIngredients(): announce the count while this tab is showing.
  $effect(() => {
    const count = n;
    if (!ready || !visible) return;
    untrack(() =>
      app.announcer.announce(
        ingredientCountText(count) + (count ? ' found.' : '. Try a broader search.'),
      ),
    );
  });

  // If the focused control in the results disappears on re-render, focus the count.
  let resultsEl: HTMLElement | undefined = $state();
  let resultsHadFocus = false;
  $effect.pre(() => {
    void rows;
    resultsHadFocus = !!resultsEl?.contains(document.activeElement);
  });
  $effect(() => {
    void rows;
    if (resultsHadFocus && !resultsEl?.contains(document.activeElement))
      focusById('ingredient-count', { preventScroll: true });
  });

  /** The filter row, folded away by default; open or closed for the rest of the visit. */
  let filtersShown = $state(false);
  const chips = $derived(appliedIngredientFilters(app.ingredientFilters));
  const filterCount = $derived(ingredientFilterCount(app.ingredientFilters));

  /** Clear one applied filter; keep keyboard focus in the chip row (or on the count). */
  async function removeChip(chip: IngredientChip, index: number) {
    app.ingredientFilters = clearIngredientChip(app.ingredientFilters, chip.key);
    await tick();
    const remaining = document.querySelectorAll<HTMLButtonElement>('#ingredient-applied .chip');
    (
      remaining[Math.min(index, remaining.length - 1)] ??
      document.getElementById('ingredient-count')
    )?.focus();
  }

  function reset() {
    app.resetIngredientFilters();
    focusById('ingredient-search');
  }

  /** A section heading's ↑ / ↓: show that section and focus its heading. */
  function jumpTo(index: number) {
    const group = groups[index];
    if (group) revealGroup('ig-group-' + group.id);
  }

  function exportGuide() {
    downloadCsv(ingredientCsv(rows), ingredientExportFileName());
    app.showToast(ingredientExportToast(n));
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
<section
  id="ingredients"
  role="tabpanel"
  tabindex="0"
  aria-labelledby="tab-ingredients"
  hidden={!visible}
>
  <div class="section-intro">
    <h2>Understand each component.</h2>
    <p>
      Purpose explains what it does. FRAC / IRAC groups describe mode of action; they are not
      efficacy ratings. Purpose, groups and chemical group come from the reviewed classification;
      type from the ingredient itself; crops from the EPA product records listing it.
    </p>
  </div>
  <div class="ingredient-sentinel" aria-hidden="true" bind:this={headSentinel}></div>
  <div class="ingredient-head" class:pinned={headPinned} bind:this={headEl}>
    <div class="ingredient-toolbar">
      <div class="search">
        <label for="ingredient-search">Search ingredient guide</label><span aria-hidden="true">
          <Icon name="search" />
        </span><input
          id="ingredient-search"
          type="search"
          placeholder="Find an ingredient, group or chemistry…"
          bind:value={app.ingredientFilters.query}
        />
      </div>
      <div class="ingredient-heading">
        <div class="ingredient-controls">
          <FilterSelect
            class="control-sort"
            id="ingredient-sort"
            label="Sort"
            compact
            options={SORT_OPTIONS}
            bind:value={app.ingredientFilters.sort as string}
          />
          <FilterSelect
            class="control-group"
            id="ingredient-group"
            label="Group by"
            compact
            clearTo="none"
            options={GROUP_OPTIONS}
            bind:value={app.ingredientFilters.group as string}
          />
          <ViewToggle
            class="control-view"
            label="Ingredient guide view"
            value={app.ingredientView}
            onchange={(view) => app.setIngredientView(view)}
          />
          <button
            type="button"
            id="ingredient-filters-toggle"
            class="filters-toggle"
            class:open={filtersShown}
            aria-expanded={filtersShown}
            aria-controls="ingredient-filters"
            onclick={() => (filtersShown = !filtersShown)}
          >
            <svg class="funnel" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M1.5 2.5h13l-5 6v5l-3-1.5v-3.5z" />
            </svg>Filters{#if filterCount}<span class="filter-badge" aria-hidden="true">
                {filterCount}
              </span><span class="sr-only">({filterCount} in use)</span>{/if}
          </button>
          <DownloadMenu
            class="control-download"
            triggerId="ingredient-download"
            printId="ingredient-print"
            canExport={ready && n > 0}
            items={[
              {
                id: 'ingredient-export',
                label: 'Ingredient list (CSV)',
                hint: 'The ingredients shown, with classification sources',
                onSelect: exportGuide,
              },
            ]}
            onPrint={() => printCurrentView(app.view)}
          />
        </div>
      </div>
    </div>
    <div
      id="ingredient-filters"
      class="ingredient-filters"
      hidden={!filtersShown}
      role="group"
      aria-label="Ingredient filters"
    >
      {#each FILTERS as spec (spec.id)}
        <FilterMultiSelect
          id={spec.id}
          label={spec.label}
          allLabel={spec.all}
          options={choices(spec.field)}
          bind:value={
            () => app.ingredientFilters[spec.field],
            (v) => (app.ingredientFilters[spec.field] = v as never)
          }
        />
      {/each}
    </div>
    <div
      id="ingredient-applied"
      class="applied"
      class:has-chips={ready && chips.length > 0}
      role="group"
      aria-label="Applied ingredient filters"
    >
      {#if ready}
        {#each chips as chip, i (JSON.stringify(chip.key))}<button
            type="button"
            class="chip removable"
            aria-label="Remove filter: {chip.label}"
            onclick={() => removeChip(chip, i)}
          >
            {chip.label}<span aria-hidden="true">×</span>
          </button>{/each}{#if chips.length}<button
            type="button"
            class="quiet small reset"
            id="ingredient-reset"
            aria-label="Reset all ingredient filters and search"
            onclick={reset}
          >
            Reset
          </button>{/if}
      {/if}
    </div>
    <!-- The result count on its own line under the controls (pinned too). -->
    <div class="result-status">
      <h3 id="ingredient-count" tabindex="-1">{ready ? ingredientCountText(n) : ''}</h3>
      {#if ready && app.ingredientResult.narrowed && n}<span
          class="status-note"
          id="ingredient-narrowed"
        >
          · Product counts are for the chosen crops
        </span>{/if}
    </div>
  </div>
  <div
    id="ingredient-results"
    role="region"
    aria-labelledby="ingredient-count"
    bind:this={resultsEl}
  >
    {#if ready && n && app.ingredientView === 'list'}
      <IngredientList {groups} onjump={jumpTo} />
    {:else if ready && n && grouped}
      {#each groups as group, i (group.id)}
        <section class="ingredient-section" aria-labelledby="ig-group-{group.id}">
          <GroupHeading
            id="ig-group-{group.id}"
            label={group.label}
            count={ingredientCountText(group.count)}
            prev={groups[i - 1]?.label}
            next={groups[i + 1]?.label}
            onjump={(d) => jumpTo(i + d)}
          />
          <div class="ingredient-grid">
            {#each group.items as row (row.key)}<IngredientCard {row} level={4} />{/each}
          </div>
        </section>
      {/each}
    {:else}
      <div class="ingredient-grid" id="ingredient-grid">
        {#each rows as row (row.key)}
          <IngredientCard {row} />
        {:else}
          {#if ready}<div class="empty">
              <h3>No matching ingredients.</h3>
              <p class="muted">Try a broader search or reset the filters.</p>
              <button data-ingredient-reset onclick={reset}>Reset filters</button>
            </div>{/if}
        {/each}
      </div>
    {/if}
  </div>
</section>

<style>
  .ingredient-head {
    /* Contain the last child's margins, so flowKeeper measures them (see ProductsTab). */
    display: flow-root;
  }
  .ingredient-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px 20px;
  }
  .ingredient-toolbar .search {
    flex: 1 1 14rem;
  }
  /* Every control in the row is --control-h tall (44px; 40px pinned). */
  .ingredient-toolbar .search input {
    box-sizing: border-box;
    height: var(--control-h, 44px);
    min-height: 0;
    padding-block: 0;
  }
  .ingredient-toolbar .search > span {
    top: auto;
    bottom: 0;
    display: flex;
    align-items: center;
    height: var(--control-h, 44px);
  }
  .ingredient-heading {
    display: flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px 16px;
  }
  /* The result count (and any note) on its own line under the controls. */
  .result-status {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    margin: 12px 0;
  }
  .result-status h3 {
    margin: 0;
    font: 700 1.25rem/1.3 var(--font-heading);
    color: var(--ink);
  }
  .status-note {
    color: var(--muted);
    font-size: 0.875rem;
  }
  .ingredient-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px 12px;
  }
  .ingredient-controls :global(.select-label) {
    white-space: nowrap;
  }
  /* Group by's choices are short: a narrower button keeps the head on one row. */
  @media screen and (min-width: 701px) {
    .ingredient-controls :global(#ingredient-group) {
      min-width: 9.5rem;
    }
    .ingredient-controls :global(#ingredient-sort) {
      min-width: 11rem;
    }
  }
  /* The filter bar: one row of compact multi-selects on wide screens. */
  .ingredient-filters {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: 10px 12px;
    margin: 16px 0 12px;
  }
  .ingredient-filters :global(.multi-field) {
    margin: 0;
  }
  .ingredient-filters :global(.multi-label) {
    margin-bottom: 4px;
    font-size: 0.875rem;
  }
  .ingredient-filters :global(.multi-trigger) {
    min-height: 40px;
    padding-block: 7px;
    font-size: 0.875rem;
  }
  /* The Filters button: the Download button's look; pressed (green) while the row is open.
     The badge counts the filters in use. */
  .filters-toggle {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    box-sizing: border-box;
    height: var(--control-h, 44px);
    min-height: 0;
    padding: 0 12px;
    border: 1px solid #87967f;
    border-radius: 6px;
    background: #fff;
    color: var(--green-dark);
    font-size: 0.875rem;
    font-weight: 600;
  }
  .filters-toggle:hover {
    background: #edf1e8;
  }
  .filters-toggle.open {
    border-color: var(--green-dark);
    background: #e2eadb;
    box-shadow: inset 0 0 0 1px var(--green-dark);
  }
  .funnel {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linejoin: round;
  }
  .filters-toggle.open .funnel {
    fill: currentColor;
  }
  .filter-badge {
    display: inline-grid;
    place-items: center;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 10px;
    background: var(--green);
    color: #fff;
    font-size: 0.75rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .ingredient-filters[hidden] {
    display: none;
  }
  .ingredient-filters[hidden] + .applied.has-chips {
    margin-top: 14px;
  }
  /* Applied-filter chips (Explore's look), with Reset at the end; hidden when none. */
  .ingredient-head .applied {
    display: none;
    align-items: center;
  }
  .ingredient-head .applied.has-chips {
    display: flex;
    margin: 0 0 12px;
  }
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
  .applied .reset {
    min-height: 32px;
    padding: 4px 10px;
  }
  /* Group-by sections: a heading with its count over each grid. */
  /* Focused controls in a section scroll clear of its stuck heading. */
  .ingredient-section .ingredient-grid :global(*) {
    scroll-margin-top: var(--group-head-h, 0px);
  }
  .ingredient-section + .ingredient-section {
    margin-top: 28px;
  }

  @media screen and (min-width: 701px) {
    /* Pinned under the tab bar: the same rows, compact (field labels read out only). */
    .ingredient-head {
      position: sticky;
      top: var(--tabs-h, 51px);
      z-index: 20;
      margin-bottom: 8px;
      background: var(--paper);
    }
    .ingredient-head.pinned {
      --control-h: 40px;
      padding: 6px 0 8px;
      box-shadow: 0 8px 10px -10px #233b2d40;
    }
    .ingredient-head.pinned .search label,
    .ingredient-head.pinned :global(.select-label),
    .ingredient-head.pinned .ingredient-filters :global(.multi-label) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .ingredient-head.pinned .ingredient-toolbar,
    .ingredient-head.pinned .ingredient-heading,
    .ingredient-head.pinned .ingredient-controls {
      align-items: center;
    }
    .ingredient-head.pinned .ingredient-filters {
      margin: 8px 0 0;
    }
    .ingredient-head.pinned .applied.has-chips {
      margin: 8px 0 0;
    }
    .ingredient-head.pinned .result-status {
      margin: 6px 0 0;
    }
    .ingredient-head.pinned .result-status h3 {
      font-size: 1rem;
    }
  }
  @media screen and (max-width: 700px) {
    .ingredient-heading,
    .ingredient-controls {
      width: 100%;
    }
    /* Same order as desktop, laid out by name: Sort and Group by share a row, then the
       view pill and Filters (filling the rest), then Download. */
    .ingredient-controls > :global(.control-sort),
    .ingredient-controls > :global(.control-group) {
      flex: 1 1 40%;
      min-width: 0;
    }
    .ingredient-controls > :global(.control-view) {
      flex: 0 0 auto;
    }
    .ingredient-controls > .filters-toggle {
      flex: 1 1 auto;
      justify-content: center;
    }
    /* The Sort and Group by fields share a row: let their buttons shrink. */
    .ingredient-controls :global(.select-field.compact .select-trigger) {
      min-width: 0;
      flex: 1 1 auto;
    }
    /* Two columns of filters when shown. */
    .ingredient-filters {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .ingredient-head .applied.has-chips {
      margin-top: 12px;
    }
  }

  @media print {
    .ingredient-toolbar .search,
    .ingredient-controls,
    .ingredient-filters,
    .applied .reset {
      display: none !important;
    }
    .ingredient-grid {
      display: grid !important;
    }
    .applied .chip.removable span {
      display: none;
    }
  }
</style>
