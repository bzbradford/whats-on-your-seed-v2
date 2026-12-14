<script lang="ts">
  import { tick } from 'svelte';
  import { MAX_COMPARE, pickerMatches, pickerStatus } from '../lib/compare';
  import { getApp } from '../lib/context';
  import { shortIngredientName } from '../lib/ingredient-names';
  import { moveIndex, scrollOptionIntoView, type MoveKey } from '../lib/multi-select';
  import type { Product } from '../lib/types';
  import SearchBox from './SearchBox.svelte';
  import { popupOption, popupPanel } from './ui/variants';

  // The matrix's product picker: a search box (the Explore search look) that lists the
  // matching products under it as you type; picking one adds it as a column. A single-pick
  // variant of the filter lists' keyboard model (FilterMultiSelect), as a WAI-ARIA
  // combobox: focus stays in the box and the highlighted product is its
  // aria-activedescendant. ↓/↑ and PageDown/PageUp move (and open the list); Enter adds
  // the highlighted product and clears the box for the next one; Escape closes the list,
  // a second Escape clears the box; Tab closes and moves on. Ranking: compare.ts.
  const app = getApp();
  const LIMIT = 50;

  let open = $state(false);
  let active = $state(-1);
  let list: HTMLElement | undefined = $state();
  let input: HTMLInputElement | undefined = $state();

  const full = $derived(app.selected.length >= MAX_COMPARE);
  const result = $derived(pickerMatches(app.catalog, app.selected, app.matrixQuery, LIMIT));
  const shown = $derived(full ? [] : result.products);
  const status = $derived(
    pickerStatus(shown.length, result.total, app.selected.length, app.matrixQuery),
  );
  const expanded = $derived(open && (full || !!app.matrixQuery.trim()));
  const optionId = (p: Product) => 'matrix-option-' + p.id;
  // aria-selected follows the highlight here (a single pick), so it mustn't bold the row.
  const optionClass = popupOption().base({
    class: 'picker-option flex-col items-stretch gap-px aria-selected:font-normal',
  });
  const subClass = 'text-xs text-ink-muted group-data-highlighted/option:text-ink-soft';

  const activeId = $derived(expanded && shown[active] ? optionId(shown[active]) : undefined);

  /** Highlight an option and scroll the list (only the list, never the page) to it. */
  async function highlight(index: number) {
    active = index;
    await tick();
    const option = shown[index];
    const el = option && list?.querySelector<HTMLElement>(`#${CSS.escape(optionId(option))}`);
    if (list && el) scrollOptionIntoView(list, el);
  }

  function pick(p: Product | undefined) {
    if (!p || !app.setComparison(p.id, true)) return;
    app.matrixQuery = '';
    open = false;
    active = -1;
    input?.focus();
  }

  function onKeydown(event: KeyboardEvent) {
    const key = event.key;
    const moves: string[] = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'];
    if (moves.includes(key)) {
      if (!app.matrixQuery.trim()) return;
      event.preventDefault();
      if (!open) {
        open = true;
        void highlight(active >= 0 ? active : shown.length ? 0 : -1);
        return;
      }
      void highlight(moveIndex(key as MoveKey, active, shown.length));
    } else if (key === 'Enter') {
      if (!expanded) return;
      event.preventDefault();
      pick(shown[active]);
    } else if (key === 'Escape') {
      if (expanded) {
        event.preventDefault();
        open = false;
      } else if (app.matrixQuery) {
        event.preventDefault();
        app.matrixQuery = '';
      }
    } else if (key === 'Tab') {
      open = false;
    }
  }

  function onInput() {
    open = true;
    if (list) list.scrollTop = 0;
    active = 0;
  }
</script>

<div
  class="relative min-w-0 flex-[1_1_22rem] print:hidden"
  data-testid="matrix-picker"
  onfocusout={(event) => {
    const next = event.relatedTarget as Node | null;
    if (!next || !event.currentTarget.contains(next)) open = false;
  }}
>
  <div class="relative">
    <SearchBox
      class="min-w-0"
      bind:input
      id="matrix-search"
      label="Add a product to compare"
      labelId="matrix-search-label"
      type="text"
      role="combobox"
      aria-expanded={expanded}
      aria-controls="matrix-picker-list"
      aria-autocomplete="list"
      aria-activedescendant={activeId}
      aria-describedby="matrix-matches"
      autocomplete="off"
      spellcheck="false"
      placeholder={full
        ? 'Comparison full: remove a product to add another'
        : 'Product, active ingredient, company or EPA number…'}
      bind:value={app.matrixQuery}
      oninput={onInput}
      onkeydown={onKeydown}
      onfocus={() => {
        open = true;
        // Text put in from elsewhere (a suggestion): highlight the first match.
        if (active < 0 && shown.length) active = 0;
      }}
    />
    <!-- The list hangs under the box, over the page (below the pinned tab bar). -->
    <div
      class={popupPanel({
        class: [
          'absolute top-[calc(100%+4px)] right-0 left-0 z-(--z-overlay)',
          'flex max-h-[min(26rem,60vh)] flex-col',
        ],
      })}
      hidden={!expanded}
    >
      <ul
        bind:this={list}
        class={[
          'peer/list relative m-0 min-h-0 flex-auto list-none overflow-y-auto',
          'overscroll-contain p-1 empty:hidden',
        ]}
        id="matrix-picker-list"
        role="listbox"
        aria-labelledby="matrix-search-label"
      >
        {#each shown as p, i (p.id)}
          <!-- Keyboard use goes through the search box (aria-activedescendant). -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li
            class={optionClass}
            id={optionId(p)}
            role="option"
            aria-selected={i === active}
            data-pick={p.id}
            data-highlighted={i === active ? '' : undefined}
            onpointermove={() => (active = i)}
            onpointerdown={(event) => event.preventDefault()}
            onclick={() => pick(p)}
          >
            <span class="font-bold">{p.name}</span>
            <span class={subClass}>
              {p.registrant} · EPA {p.registration_number}{p.record_type === 'DP'
                ? ' · Distributor product'
                : ''}
            </span>
            {#if p.ingredients.length}<span class={[subClass, 'truncate']}>
                {p.ingredients.map((a) => shortIngredientName(a.name)).join(', ')}
              </span>{/if}
          </li>
        {/each}
      </ul>
      {#if full || !shown.length || result.total > shown.length}<p
          class={[
            'm-0 border-t border-line px-3.5 py-2.5 text-sm text-ink-muted',
            'peer-empty/list:border-t-0',
          ]}
          data-testid="picker-note"
        >
          {status}
        </p>{/if}
    </div>
  </div>
  <!-- Read out as the list changes (the list's own note shows it on screen). -->
  <p id="matrix-matches" class="sr-only" role="status" aria-atomic="true">
    {status}
  </p>
</div>

<style>
  @media (forced-colors: active) {
    :global(.picker-option[data-highlighted]) {
      outline: 2px solid Highlight;
    }
  }
</style>
