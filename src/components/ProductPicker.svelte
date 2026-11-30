<script lang="ts">
  import { tick } from 'svelte';
  import { MAX_COMPARE, pickerMatches, pickerStatus } from '../lib/compare';
  import { getApp } from '../lib/context';
  import { shortIngredientName } from '../lib/ingredient-names';
  import { moveIndex, type MoveKey } from '../lib/multi-select';
  import type { Product } from '../lib/types';
  import Icon from './Icon.svelte';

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
  const activeId = $derived(expanded && shown[active] ? optionId(shown[active]) : undefined);

  /** Highlight an option and scroll the list (only the list, never the page) to it. */
  async function highlight(index: number) {
    active = index;
    await tick();
    const option = shown[index];
    const el = option && list?.querySelector<HTMLElement>(`#${CSS.escape(optionId(option))}`);
    if (!list || !el) return;
    const bottom = el.offsetTop + el.offsetHeight;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop - 4;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight + 4;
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
  class="picker"
  onfocusout={(event) => {
    const next = event.relatedTarget as Node | null;
    if (!next || !event.currentTarget.contains(next)) open = false;
  }}
>
  <div class="picker-anchor">
    <div class="search">
      <label for="matrix-search" id="matrix-search-label">Add a product to compare</label><span
        aria-hidden="true"
      >
        <Icon name="search" />
      </span><input
        bind:this={input}
        id="matrix-search"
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
    </div>
    <div class="picker-popup" hidden={!expanded}>
      <ul
        bind:this={list}
        class="picker-list"
        id="matrix-picker-list"
        role="listbox"
        aria-labelledby="matrix-search-label"
      >
        {#each shown as p, i (p.id)}
          <!-- Keyboard use goes through the search box (aria-activedescendant). -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li
            class="picker-option"
            id={optionId(p)}
            role="option"
            aria-selected={i === active}
            data-pick={p.id}
            data-highlighted={i === active ? '' : undefined}
            onpointermove={() => (active = i)}
            onpointerdown={(event) => event.preventDefault()}
            onclick={() => pick(p)}
          >
            <span class="picker-name">{p.name}</span>
            <span class="picker-sub">
              {p.registrant} · EPA {p.registration_number}{p.record_type === 'DP'
                ? ' · Distributor product'
                : ''}
            </span>
            {#if p.ingredients.length}<span class="picker-ai">
                {p.ingredients.map((a) => shortIngredientName(a.name)).join(', ')}
              </span>{/if}
          </li>
        {/each}
      </ul>
      {#if full || !shown.length || result.total > shown.length}<p class="picker-note">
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
  .picker {
    position: relative;
    flex: 1 1 22rem;
    min-width: 0;
  }
  .picker-anchor {
    position: relative;
  }
  .picker .search {
    min-width: 0;
  }
  /* The list hangs under the box, over the page (below the pinned tab bar). */
  .picker-popup {
    position: absolute;
    z-index: 25;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    display: flex;
    flex-direction: column;
    max-height: min(26rem, 60vh);
    border: 1px solid #b7c8af;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 8px 28px #122b3330;
    font: 0.9375rem/1.4 var(--font-body);
    color: var(--ink);
  }
  .picker-popup[hidden] {
    display: none;
  }
  .picker-list {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    margin: 0;
    padding: 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  .picker-list:empty {
    display: none;
  }
  .picker-option {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 8px 10px;
    border-radius: 5px;
    cursor: pointer;
  }
  .picker-option[data-highlighted] {
    background: #e7efdf;
    color: var(--green-dark);
  }
  .picker-name {
    font-weight: 700;
  }
  .picker-sub,
  .picker-ai {
    color: var(--muted);
    font-size: 0.8125rem;
  }
  .picker-option[data-highlighted] .picker-sub,
  .picker-option[data-highlighted] .picker-ai {
    color: #3e5a40;
  }
  .picker-ai {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .picker-note {
    margin: 0;
    padding: 10px 14px;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: 0.875rem;
  }
  .picker-list:empty + .picker-note {
    border-top: 0;
  }
  @media (forced-colors: active) {
    .picker-option[data-highlighted] {
      outline: 2px solid Highlight;
    }
  }
  @media print {
    .picker {
      display: none;
    }
  }
</style>
