<script lang="ts">
  import { Popover } from 'bits-ui';
  import { tick } from 'svelte';
  import { selectionSummary } from '../lib/filters';
  import {
    matchOptions,
    matchStatus,
    moveIndex,
    spaceToggles,
    type MoveKey,
    type MultiOption,
  } from '../lib/multi-select';

  // A filter's choice list: a button in the CPN field style that summarises the choice
  // ("All purposes", "Fungicide", "3 selected") and opens an overlay (Bits UI Popover)
  // with a text box that narrows the options and a multi-select list of checkable
  // options, each with its product count.
  //
  // Keyboard: Enter, Space, ↓ or ↑ on the button opens the list. In the list (focus stays in the text box, the highlighted option is its
  // aria-activedescendant, as in the WAI-ARIA combobox pattern): typing narrows the list;
  // ↑/↓, PageUp/PageDown (and Home/End while the box is empty) move the highlight;
  // Enter toggles it, as does Space until something is typed (or after the arrows were
  // used); Escape closes and returns focus to the button; Tab closes and moves on.
  let {
    id,
    label,
    allLabel,
    options,
    value = $bindable(),
  }: {
    /** The button's id (the label's `for`). */
    id: string;
    label: string;
    /** Shown when nothing is chosen, e.g. "All purposes". */
    allLabel: string;
    options: MultiOption[];
    /** The chosen values, kept in option order. */
    value: string[];
  } = $props();

  let open = $state(false);
  let text = $state('');
  let active = $state(-1);
  /** The arrow keys moved through the list since the last typing (Space then toggles). */
  let navigated = $state(false);
  let input: HTMLInputElement | undefined = $state();
  let list: HTMLElement | undefined = $state();
  /** Tab closes the list and lets focus move on, instead of returning it to the button. */
  let leaving = false;

  const shown = $derived(matchOptions(options, text));
  const chosen = $derived(new Set(value));
  const summary = $derived(
    selectionSummary(
      options.filter((o) => chosen.has(o.value)).map((o) => o.short ?? o.label),
      allLabel,
    ),
  );
  const status = $derived(matchStatus(shown.length, options.length, text));
  const optionId = (o: MultiOption) => `${id}-option-${options.indexOf(o)}`;

  function toggle(option: MultiOption | undefined) {
    if (!option) return;
    const next = chosen.has(option.value)
      ? value.filter((v) => v !== option.value)
      : options.map((o) => o.value).filter((v) => v === option.value || chosen.has(v));
    value = next;
  }

  /** Highlight an option and scroll the list (only the list, never the page) to it. */
  async function highlight(index: number) {
    active = index;
    await tick();
    const option = shown[index];
    const el = option && list?.querySelector<HTMLElement>(`#${CSS.escape(optionId(option))}`);
    if (!list || !el) return;
    // The list is the option's offsetParent (position: relative).
    const bottom = el.offsetTop + el.offsetHeight;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop - 4;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight + 4;
  }

  function onOpenChange(next: boolean) {
    if (next) {
      text = '';
      navigated = false;
      leaving = false;
      // The first chosen option, else none: the first ↓ goes to the top of the list.
      void highlight(options.findIndex((o) => chosen.has(o.value)));
    }
  }

  function onKeydown(event: KeyboardEvent) {
    const key = event.key;
    if (key === 'Tab') {
      // Close and let the browser move focus on from the button, as if the list weren't there.
      leaving = true;
      open = false;
      document.getElementById(id)?.focus();
      return;
    }
    const moves: MoveKey[] = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'];
    if (!text) moves.push('Home', 'End');
    if ((moves as string[]).includes(key)) {
      event.preventDefault();
      navigated = true;
      void highlight(moveIndex(key as MoveKey, active, shown.length));
      return;
    }
    if (key === 'Enter' || (key === ' ' && spaceToggles(text, navigated))) {
      event.preventDefault();
      toggle(shown[active]);
    }
  }

  function onInput() {
    navigated = false;
    void highlight(shown.length ? 0 : -1);
  }
</script>

<div class="field multi-field">
  <label class="multi-label" id="{id}-label" for={id}>{label}</label>
  <div class="multi-control">
    <Popover.Root bind:open {onOpenChange}>
      <Popover.Trigger
        {id}
        class="multi-trigger{value.length ? ' active' : ''}"
        aria-labelledby="{id}-label {id}-value"
        onkeydown={(event: KeyboardEvent) => {
          // As a select: ↓ / ↑ open the list too.
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            onOpenChange(true);
            open = true;
          }
        }}
      >
        <span class="multi-value" id="{id}-value">{summary}</span><span
          class="chevron"
          aria-hidden="true"
        ></span>
      </Popover.Trigger>
      {#if value.length}
        <!-- A sibling of the button (buttons can't nest), drawn over its right end. -->
        <button
          type="button"
          class="multi-clear"
          id="{id}-clear"
          aria-label="Clear {label} filter"
          title="Clear this filter"
          onclick={() => {
            value = [];
            document.getElementById(id)?.focus();
          }}
        >
          <span aria-hidden="true">×</span>
        </button>
      {/if}
      <Popover.Portal>
        <!-- The page is scroll-locked while open and the list's own scrolling never chains
           to it (the sticky header could otherwise move the button out from under it). -->
        <Popover.Content
          class="multi-content"
          aria-labelledby="{id}-label"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          preventScroll
          trapFocus={false}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            if (leaving) event.preventDefault();
          }}
        >
          <input
            bind:this={input}
            bind:value={text}
            class="multi-search"
            type="text"
            role="combobox"
            aria-labelledby="{id}-label"
            aria-describedby="{id}-hint"
            aria-expanded="true"
            aria-controls="{id}-list"
            aria-autocomplete="list"
            aria-activedescendant={shown[active] ? optionId(shown[active]) : undefined}
            autocomplete="off"
            spellcheck="false"
            placeholder="Type to filter…"
            oninput={onInput}
            onkeydown={onKeydown}
          />
          <span class="sr-only" id="{id}-hint">
            Arrow keys move through the options; Enter checks or unchecks one.
          </span>
          <ul
            bind:this={list}
            class="multi-list"
            id="{id}-list"
            role="listbox"
            aria-labelledby="{id}-label"
            aria-multiselectable="true"
          >
            {#each shown as option, i (option.value)}
              {@const checked = chosen.has(option.value)}
              <!-- Keyboard use goes through the text box (aria-activedescendant). -->
              <!-- svelte-ignore a11y_click_events_have_key_events -->
              <li
                class="multi-option"
                id={optionId(option)}
                role="option"
                aria-selected={checked}
                data-highlighted={i === active ? '' : undefined}
                onpointermove={() => (active = i)}
                onpointerdown={(event) => event.preventDefault()}
                onclick={() => {
                  active = i;
                  toggle(option);
                  input?.focus({ preventScroll: true });
                }}
              >
                <span class="multi-box" class:checked aria-hidden="true"></span><span
                  class="multi-option-label"
                >
                  {option.label}
                </span>{#if option.count !== undefined}<span class="multi-count">
                    ({option.count.toLocaleString()})
                  </span>{/if}
              </li>
            {/each}
          </ul>
          {#if !shown.length}<p class="multi-empty">No options match “{text.trim()}”.</p>{/if}
          <span class="sr-only" role="status">{status}</span>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  </div>
</div>

<style>
  .multi-label {
    display: block;
    margin-bottom: 7px;
    font-weight: 600;
    color: var(--ink);
  }
  /* Button: the legacy .field select look (border, radius, chevron), like FilterSelect. */
  .multi-field :global(.multi-trigger) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 9px 10px;
    border: 1px solid var(--control-border);
    border-radius: 6px;
    background: #fff;
    color: var(--ink);
    font-size: 0.9375rem;
    font-weight: 400;
    text-align: left;
  }
  .multi-field :global(.multi-trigger:hover:not(:disabled)) {
    background: #f7f9f3;
    border-color: #4f6b4d;
  }
  .multi-control {
    position: relative;
  }
  /* Room for the clear button between the text and the chevron. */
  :global(.multi-trigger.active) .multi-value {
    margin-right: 30px;
  }
  .multi-clear {
    position: absolute;
    top: 50%;
    right: 28px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    min-height: 26px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--green-dark);
    font-size: 1.25rem;
    line-height: 1;
    transform: translateY(-50%);
  }
  .multi-clear:hover {
    background: #c9dcb4;
  }
  /* Something is chosen: a light green fill and green border, so changed filters stand
     out from the ones left at "All …" (the text says what was chosen). */
  .multi-field :global(.multi-trigger.active) {
    background: var(--in-use);
    border-color: var(--green);
    box-shadow: inset 3px 0 0 var(--green);
    color: var(--green-dark);
    font-weight: 600;
  }
  .multi-field :global(.multi-trigger.active:hover:not(:disabled)) {
    background: var(--in-use-hover);
    border-color: var(--green-dark);
  }
  .multi-value {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chevron {
    flex: none;
    width: 8px;
    height: 8px;
    margin: 0 2px 3px;
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(45deg);
  }
  /* The overlay is portalled to <body>, so these are global but uniquely named. */
  :global(.multi-content) {
    z-index: 60;
    display: flex;
    flex-direction: column;
    width: max(var(--bits-popover-anchor-width), 20rem);
    max-width: calc(100vw - 16px);
    max-height: min(26rem, var(--bits-popover-content-available-height));
    border: 1px solid var(--popup-border);
    border-radius: 8px;
    background: #fff;
    box-shadow: var(--popup-shadow);
    font: 0.9375rem/1.4 var(--font-body);
    color: var(--ink);
  }
  :global(.multi-content) .multi-search {
    flex: none;
    margin: 6px 6px 2px;
    min-height: 40px;
    padding: 7px 10px;
    border: 1px solid var(--control-border);
    border-radius: 6px;
    background: #fff;
    color: var(--ink);
    font: inherit;
  }
  /* Focus ring drawn inside the box: the global ring (offset plus a white halo) spilled
     past the overlay's edge and looked cut off behind it. */
  :global(.multi-content) .multi-search:focus-visible {
    outline: 2px solid var(--green-dark);
    outline-offset: -1px;
    box-shadow: none;
    border-color: var(--green-dark);
  }
  :global(.multi-content) .multi-list {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    margin: 0;
    padding: 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  .multi-option {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-height: 36px;
    padding: 8px 10px;
    border-radius: 5px;
    cursor: pointer;
  }
  .multi-option[data-highlighted] {
    background: var(--highlight);
    color: var(--green-dark);
  }
  .multi-option[aria-selected='true'] {
    font-weight: 700;
  }
  /* A drawn checkbox (the option, not this box, carries the checked state). */
  .multi-box {
    flex: none;
    position: relative;
    top: 3px;
    width: 16px;
    height: 16px;
    border: 1.5px solid #6c7f69;
    border-radius: 3px;
    background: #fff;
  }
  .multi-box.checked {
    border-color: var(--green);
    background: var(--green);
  }
  .multi-box.checked::after {
    content: '';
    position: absolute;
    left: 4px;
    top: 0;
    width: 5px;
    height: 10px;
    border: solid #fff;
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
  }
  .multi-option-label {
    min-width: 0;
  }
  .multi-count {
    margin-left: auto;
    padding-left: 12px;
    color: var(--muted);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  .multi-option[data-highlighted] .multi-count {
    color: inherit;
  }
  .multi-empty {
    margin: 0;
    padding: 10px 14px 14px;
    color: var(--muted);
    font-size: 0.875rem;
  }
  @media (forced-colors: active) {
    .multi-option[data-highlighted] {
      outline: 2px solid Highlight;
    }
    .multi-box.checked {
      background: Highlight;
    }
  }
</style>
