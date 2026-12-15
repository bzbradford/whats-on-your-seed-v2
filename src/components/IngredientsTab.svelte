<script lang="ts">
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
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
  import { PHONE, scroller, tabsBottom } from '../lib/sticky';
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
  import TabIntro from './TabIntro.svelte';
  import ViewToggle from './ViewToggle.svelte';
  import Button from './ui/Button.svelte';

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
  /** Phones always show the List (as compact cards there), without the Cards / List pill;
      the saved choice is kept for wider screens (as Explore). */
  const phone = new MediaQuery(PHONE, false);
  const listView = $derived(phone.current || app.ingredientView === 'list');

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
      traits: listView,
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
  let sentinel: HTMLElement | undefined = $state();

  function toggleFilters() {
    if (!headPinned) {
      filtersShown = !filtersShown;
      return;
    }
    filtersShown = true;
    // Just past the point where the head pins (its sentinel under the stuck tab bar).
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

  /** Phones: Sort and Group by share the first toolbar row, filling it. */
  const halfRowClass = 'phone:min-w-0 phone:flex-[1_1_40%]';
  /** The card grid: three columns, two below 1000px, one on narrow pages. */
  const gridClass = 'grid grid-cols-3 gap-4.25 max-[1000px]:grid-cols-2 max-[700px]:grid-cols-1';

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
  <TabIntro
    title="Understand each component."
    intro="Purpose explains what it does. FRAC / IRAC groups describe mode of action; they are not efficacy ratings. Purpose, groups and chemical group come from the reviewed classification; type from the ingredient itself; crops from the EPA product records listing it."
  />
  <!-- Contained margins (flow-root), so flowKeeper measures them (see ProductsTab). While
       pinned (desktop) it is compact: search and select labels read out only, the filter
       row folded away. -->
  <PinnedHead
    class="flow-root desktop:mb-2 pinned:pt-1.5 pinned:pb-2"
    testid="ingredient-head"
    {visible}
    bind:pinned={headPinned}
    bind:sentinel
  >
    <div class="flex flex-wrap items-end gap-x-5 gap-y-3 pinned:items-center">
      <SearchBox
        id="ingredient-search"
        label="Search ingredient guide"
        placeholder="Ingredient, group or chemistry…"
        sized
        class="flex-[1_1_14rem] print:hidden"
        bind:value={app.ingredientFilters.query}
      />
      <!-- Same order as Explore. Phones: Sort and Group by share a row, then
           Filters (filling the rest) and Download (icon only); no view pill (always List). -->
      <div
        class="flex flex-[0_1_auto] flex-wrap items-end gap-x-3 gap-y-2.5 print:hidden phone:w-full pinned:items-center"
      >
        <FilterSelect
          class={halfRowClass}
          id="ingredient-sort"
          label="Sort"
          compact
          minWidth="11rem"
          options={SORT_OPTIONS}
          bind:value={app.ingredientFilters.sort as string}
        />
        <FilterSelect
          class={halfRowClass}
          id="ingredient-group"
          label="Group by"
          compact
          minWidth="9.5rem"
          clearTo="none"
          options={GROUP_OPTIONS}
          bind:value={app.ingredientFilters.group as string}
        />
        {#if !phone.current}<ViewToggle
            label="Ingredient guide view"
            value={app.ingredientView}
            onchange={(view) => app.setIngredientView(view)}
          />{/if}
        <FiltersButton
          id="ingredient-filters-toggle"
          class="phone:flex-auto phone:justify-center"
          open={rowShown}
          count={filterCount}
          controls="ingredient-filters"
          onclick={toggleFilters}
        />
        <DownloadMenu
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
    <!-- The filter bar: one row of compact multi-selects on wide screens, two columns on
         phones. -->
    <div
      id="ingredient-filters"
      class="mt-4 mb-3 grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-3 gap-y-2.5 print:hidden phone:grid-cols-2"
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
          compact
          options={choices(spec.field)}
          bind:value={
            () => app.ingredientFilters[spec.field],
            (v) => (app.ingredientFilters[spec.field] = v as never)
          }
        />
      {/each}
    </div>
    <!-- Applied-filter chips, with Reset at the end. -->
    <AppliedChips
      id="ingredient-applied"
      label="Applied ingredient filters"
      chips={ready ? chips : []}
      countId="ingredient-count"
      class={['items-center', rowShown ? 'phone:mt-3' : 'mt-3.5', 'pinned:mt-2 pinned:mb-0'].join(
        ' ',
      )}
      onremove={(chip) =>
        (app.ingredientFilters = clearIngredientChip(app.ingredientFilters, chip.key))}
    >
      {#snippet trailing()}<Button
          variant="quiet"
          size="sm"
          class="min-h-8 px-2.5 py-1 print:hidden"
          id="ingredient-reset"
          aria-label="Reset all ingredient filters and search"
          onclick={reset}
        >
          Reset
        </Button>{/snippet}
    </AppliedChips>
    <!-- The result count on its own line under the controls (pinned too). -->
    <ResultStatus
      id="ingredient-count"
      count={ready ? countOf(n, 'ingredient') : ''}
      note={ready && app.ingredientResult.narrowed && n
        ? 'Product counts are for the chosen crops'
        : null}
      noteId="ingredient-narrowed"
      class="my-3 pinned:mt-1.5 pinned:mb-0"
    />
  </PinnedHead>
  <div
    id="ingredient-results"
    role="region"
    aria-labelledby="ingredient-count"
    bind:this={resultsEl}
  >
    {#if ready && n && listView}
      <IngredientList {groups} onjump={jumpTo} />
    {:else if ready && n && grouped}
      {#each groups as group, i (group.id)}
        <section class="not-first:mt-7" aria-labelledby="ig-group-{group.id}">
          <GroupHeading
            id="ig-group-{group.id}"
            label={group.label}
            count={countOf(group.count, 'ingredient')}
            prev={groups[i - 1]?.label}
            next={groups[i + 1]?.label}
            onjump={(d) => jumpTo(i + d)}
          />
          <!-- Focused controls scroll clear of the stuck heading (--group-head-h). -->
          <div class={[gridClass, '**:scroll-mt-(--group-head-h,0px)']}>
            {#each group.items as row (row.key)}<IngredientCard {row} level={4} />{/each}
          </div>
        </section>
      {/each}
    {:else}
      <div class={gridClass} id="ingredient-grid">
        {#each rows as row (row.key)}
          <IngredientCard {row} />
        {:else}
          {#if ready}<div class="empty">
              <h3>No matching ingredients.</h3>
              <p class="muted">Try a broader search or reset the filters.</p>
              <Button data-ingredient-reset onclick={reset}>Reset filters</Button>
            </div>{/if}
        {/each}
      </div>
    {/if}
  </div>
</section>
