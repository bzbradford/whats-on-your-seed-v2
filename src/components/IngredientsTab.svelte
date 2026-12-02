<script lang="ts">
  import { untrack } from 'svelte';
  import { focusById } from '../lib/page-dom';
  import { getApp } from '../lib/context';
  import { downloadCsv } from '../lib/csv';
  import { count as countOf } from '../lib/format';
  import {
    INGREDIENT_SORTS,
    appliedIngredientFilters,
    clearIngredientChip,
    INGREDIENT_FILTER_CONTROLS,
    ingredientChoices,
    ingredientFilterCount,
    type IngredientFilter,
  } from '../lib/ingredients';
  import {
    ingredientCsv,
    ingredientExportFileName,
    ingredientExportToast,
  } from '../lib/ingredient-csv';
  import { INGREDIENT_GROUPS, groupIngredients } from '../lib/ingredient-groups';
  import { revealGroup } from '../lib/group-nav';
  import { printCurrentView } from '../lib/print';
  import { scroller, tabsBottom } from '../lib/sticky';
  import { sortOptions } from '../lib/sorts';
  import AppliedChips from './AppliedChips.svelte';
  import DownloadMenu from './DownloadMenu.svelte';
  import FilterMultiSelect from './FilterMultiSelect.svelte';
  import FiltersButton from './FiltersButton.svelte';
  import FilterSelect, { type SelectOption } from './FilterSelect.svelte';
  import GroupHeading from './GroupHeading.svelte';
  import IngredientCard from './IngredientCard.svelte';
  import IngredientList from './IngredientList.svelte';
  import PinnedHead from './PinnedHead.svelte';
  import ResultStatus from './ResultStatus.svelte';
  import SearchBox from './SearchBox.svelte';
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

  const SORT_OPTIONS: SelectOption[] = sortOptions(INGREDIENT_SORTS);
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
  const choices = (field: IngredientFilter) =>
    ingredientChoices(
      app.catalog,
      field,
      app.ingredientOptions[field],
      ready ? app.ingredientFacets[field] : null,
    );

  // ---- announcements and focus -----------------------------------------------

  // Legacy renderIngredients(): announce the count while this tab is showing.
  $effect(() => {
    const count = n;
    if (!ready || !visible) return;
    untrack(() =>
      app.announcer.announce(
        countOf(count, 'ingredient') + (count ? ' found.' : '. Try a broader search.'),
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
  /**
   * While the head is pinned the filter row folds away (it could take half a short
   * window); the Filters button then scrolls back to the full head with the row open.
   */
  let headPinned = $state(false);
  const rowShown = $derived(filtersShown && !headPinned);
  let filtersEl: HTMLElement | undefined = $state();
  let sentinel: HTMLElement | null = null;

  function toggleFilters() {
    if (!headPinned) {
      filtersShown = !filtersShown;
      return;
    }
    filtersShown = true;
    // Just past the point where the head pins (its sentinel under the stuck tab bar).
    sentinel ??= document.querySelector('.ingredient-sentinel');
    if (sentinel)
      scroller().scrollBy({
        top: sentinel.getBoundingClientRect().top - tabsBottom() - 1,
        behavior: 'instant',
      });
  }

  // Focus in the row as it folds away (the head pinned): keep it on the Filters button.
  $effect.pre(() => {
    if (headPinned && filtersEl?.contains(document.activeElement))
      focusById('ingredient-filters-toggle', { preventScroll: true });
  });
  const chips = $derived(appliedIngredientFilters(app.ingredientFilters));
  const filterCount = $derived(ingredientFilterCount(app.ingredientFilters));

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
  <PinnedHead
    class="ingredient-head"
    sentinelClass="ingredient-sentinel"
    testid="ingredient-head"
    {visible}
    bind:pinned={headPinned}
  >
    <div class="ingredient-toolbar">
      <SearchBox
        id="ingredient-search"
        label="Search ingredient guide"
        placeholder="Ingredient, group or chemistry…"
        sized
        bind:value={app.ingredientFilters.query}
      />
      <div class="ingredient-heading">
        <div class="ingredient-controls">
          <FilterSelect
            class="control-sort"
            id="ingredient-sort"
            label="Sort"
            compact
            minWidth="11rem"
            options={SORT_OPTIONS}
            bind:value={app.ingredientFilters.sort as string}
          />
          <FilterSelect
            class="control-group"
            id="ingredient-group"
            label="Group by"
            compact
            minWidth="9.5rem"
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
          <FiltersButton
            id="ingredient-filters-toggle"
            open={rowShown}
            count={filterCount}
            controls="ingredient-filters"
            onclick={toggleFilters}
          />
          <DownloadMenu
            class="control-download"
            triggerId="ingredient-download"
            iconOnPhone
            canExport={ready && n > 0}
            items={[
              {
                id: 'ingredient-export',
                label: 'Ingredient list (CSV)',
                hint: 'The ingredients shown, with classification sources',
                onSelect: exportGuide,
              },
            ]}
            print={{
              id: 'ingredient-print',
              label: 'Print this view',
              onSelect: () => printCurrentView(app.view),
            }}
          />
        </div>
      </div>
    </div>
    <div
      id="ingredient-filters"
      class="ingredient-filters"
      hidden={!rowShown}
      bind:this={filtersEl}
      role="group"
      aria-label="Ingredient filters"
    >
      {#each INGREDIENT_FILTER_CONTROLS as spec (spec.id)}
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
    <AppliedChips
      id="ingredient-applied"
      label="Applied ingredient filters"
      chips={ready ? chips : []}
      countId="ingredient-count"
      onremove={(chip) =>
        (app.ingredientFilters = clearIngredientChip(app.ingredientFilters, chip.key))}
    >
      {#snippet trailing()}<button
          type="button"
          class="quiet small reset"
          id="ingredient-reset"
          aria-label="Reset all ingredient filters and search"
          onclick={reset}
        >
          Reset
        </button>{/snippet}
    </AppliedChips>
    <!-- The result count on its own line under the controls (pinned too). -->
    <ResultStatus
      id="ingredient-count"
      count={ready ? countOf(n, 'ingredient') : ''}
      note={ready && app.ingredientResult.narrowed && n
        ? 'Product counts are for the chosen crops'
        : null}
      noteId="ingredient-narrowed"
      noteClass="status-note"
    />
  </PinnedHead>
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
            count={countOf(group.count, 'ingredient')}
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
  .ingredient-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 17px;
  }
  @media (max-width: 1000px) {
    .ingredient-grid {
      grid-template-columns: 1fr 1fr;
    }
  }
  @media (max-width: 700px) {
    .ingredient-grid {
      grid-template-columns: 1fr;
    }
  }
  @media print {
    .ingredient-grid {
      display: none !important;
    }
  }
  :global(.ingredient-head) {
    /* Contain the last child's margins, so flowKeeper measures them (see ProductsTab). */
    display: flow-root;
  }
  .ingredient-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px 20px;
  }
  .ingredient-toolbar :global(.search) {
    flex: 1 1 14rem;
  }
  .ingredient-heading {
    display: flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px 16px;
  }
  /* The result count (and any note) on its own line under the controls. */
  .ingredient-filters ~ :global(.result-status) {
    margin: 12px 0;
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
  .ingredient-filters[hidden] {
    display: none;
  }
  .ingredient-filters[hidden] + :global(.applied.has-chips) {
    margin-top: 14px;
  }
  /* Applied-filter chips, with Reset at the end. */
  .ingredient-filters + :global(.applied) {
    align-items: center;
  }
  :global(.applied) .reset {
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
    /* PinnedHead: sticky, compact while pinned (search and select labels read out only;
       the filter row folds away). */
    :global(.ingredient-head) {
      margin-bottom: 8px;
    }
    :global(.ingredient-head.pinned) {
      padding: 6px 0 8px;
    }
    :global(.ingredient-head.pinned) .ingredient-toolbar,
    :global(.ingredient-head.pinned) .ingredient-heading,
    :global(.ingredient-head.pinned) .ingredient-controls {
      align-items: center;
    }
    :global(.ingredient-head.pinned) .ingredient-filters + :global(.applied.has-chips) {
      margin: 8px 0 0;
    }
    :global(.ingredient-head.pinned) .ingredient-filters ~ :global(.result-status) {
      margin: 6px 0 0;
    }
  }
  @media screen and (max-width: 700px) {
    .ingredient-heading,
    .ingredient-controls {
      width: 100%;
    }
    /* Same order as desktop, laid out by name: Sort and Group by share a row, then the
       view pill, Filters (filling the rest) and Download (icon only). */
    .ingredient-controls > :global(.control-sort),
    .ingredient-controls > :global(.control-group) {
      flex: 1 1 40%;
      min-width: 0;
    }
    .ingredient-controls > :global(.control-view) {
      flex: 0 0 auto;
    }
    .ingredient-controls > :global(.filters-toggle) {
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
    .ingredient-filters + :global(.applied.has-chips) {
      margin-top: 12px;
    }
  }

  @media print {
    .ingredient-toolbar :global(.search),
    .ingredient-controls,
    .ingredient-filters,
    :global(.applied) .reset {
      display: none !important;
    }
    .ingredient-grid {
      display: grid !important;
    }
  }
</style>
