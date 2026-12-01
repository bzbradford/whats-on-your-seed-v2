<script lang="ts" module>
  export interface SelectOption {
    value: string;
    label: string;
    /** Products this option would show (given the other filters); shown in the list only. */
    count?: number;
  }
</script>

<script lang="ts">
  import { Select } from 'bits-ui';

  // A single-choice dropdown (Bits UI Select) in the CPN field style, its label above it
  // (as the filters' are). The trigger is a combobox button named by the label and the
  // current choice ("Sort, Product name A–Z"); clicking the label focuses and opens it
  // (a Bits trigger opens on pointer-down, so the label's own click wouldn't). The list
  // supports arrow keys, Home/End and type-ahead. `allLabel` adds an "All …" choice that
  // stands for the empty value. Used by Sort and Group by; the filters are multi-selects
  // (FilterMultiSelect).
  let {
    id,
    label,
    value = $bindable(),
    options,
    allLabel,
    compact = false,
    clearTo,
    class: className = '',
  }: {
    id: string;
    label: string;
    value: string;
    options: SelectOption[];
    allLabel?: string;
    /** A results-head control (Sort, Group by): smaller label and text. */
    compact?: boolean;
    /**
     * The default value (Group by: 'none'). Given, a changed choice looks like a filter in
     * use (green fill) and gets a × that puts the default back.
     */
    clearTo?: string;
    /** A class on the root, so a toolbar can lay its controls out by name. */
    class?: string;
  } = $props();

  const changed = $derived(clearTo !== undefined && value !== clearTo);

  let open = $state(false);

  /** The label focuses and opens the list (its default click wouldn't reach Bits). */
  function openFromLabel(event: MouseEvent) {
    event.preventDefault();
    document.getElementById(id)?.focus();
    open = true;
  }

  /** Bits treats '' as "nothing selected", so the All choice uses a sentinel. */
  const ALL = '__all__';
  const items = $derived([
    ...(allLabel !== undefined ? [{ value: ALL, label: allLabel }] : []),
    ...options,
  ]);
  const internal = $derived(value === '' && allLabel !== undefined ? ALL : value);
  const selectedLabel = $derived(items.find((i) => i.value === internal)?.label ?? allLabel ?? '');
</script>

<div class="field select-field {className}" class:compact>
  <!-- Mouse only: keyboard users reach the button itself. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <label class="select-label" id="{id}-label" for={id} onclick={openFromLabel}>{label}</label>
  <div class="select-control">
    <Select.Root
      type="single"
      {items}
      value={internal}
      bind:open
      onValueChange={(v) => (value = v === ALL ? '' : v)}
    >
      <Select.Trigger
        {id}
        class="select-trigger{changed ? ' active' : ''}"
        aria-labelledby="{id}-label {id}-value"
      >
        <span class="select-value" id="{id}-value">{selectedLabel}</span><span
          class="chevron"
          aria-hidden="true"
        ></span>
      </Select.Trigger>
      <Select.Portal>
        <!-- The page doesn't scroll while the list is open (Bits' scroll lock) and the list's
           own scrolling never chains to it: otherwise the sticky header the list hangs from
           pins or moves, and the list jumps with it. -->
        <Select.Content class="select-content" sideOffset={4} collisionPadding={8} preventScroll>
          <Select.Viewport class="select-viewport">
            {#each items as item (item.value)}
              <Select.Item value={item.value} label={item.label} class="select-item">
                {#snippet children({ selected })}
                  <span class="select-check" aria-hidden="true">
                    {selected ? '✓' : ''}
                  </span>{item.label}{#if 'count' in item && item.count !== undefined}<span
                      class="select-count"
                    >
                      ({item.count.toLocaleString()})
                    </span>{/if}
                {/snippet}
              </Select.Item>
            {/each}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
    {#if changed}
      <!-- A sibling of the button (buttons can't nest), drawn over its right end. -->
      <button
        type="button"
        class="select-clear"
        id="{id}-clear"
        aria-label="Clear {label}"
        title="Clear {label}"
        onclick={() => {
          value = clearTo!;
          document.getElementById(id)?.focus();
        }}
      >
        <span aria-hidden="true">×</span>
      </button>
    {/if}
  </div>
</div>

<style>
  .select-control {
    position: relative;
  }
  /* Changed from the default: the filters' "in use" look (FilterMultiSelect), with a ×
     between the text and the chevron. */
  .select-field :global(.select-trigger.active) {
    background: var(--in-use);
    border-color: var(--green);
    box-shadow: inset 3px 0 0 var(--green);
    color: var(--green-dark);
    font-weight: 600;
  }
  .select-field :global(.select-trigger.active:hover:not(:disabled)) {
    background: var(--in-use-hover);
    border-color: var(--green-dark);
  }
  :global(.select-trigger.active) .select-value {
    margin-right: 30px;
  }
  .select-clear {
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
  .select-clear:hover {
    background: #c9dcb4;
  }
  /* The global legacy `.result-heading label` (flex, gap) doesn't apply: a block label. */
  .select-field .select-label {
    display: block;
    margin-bottom: 7px;
    font-weight: 600;
    color: var(--ink);
  }
  .select-field.compact {
    margin: 0;
  }
  .select-field.compact .select-label {
    width: auto;
    margin: 0 0 4px;
    font-size: 0.875rem;
  }
  /* Trigger: looks like the legacy .field select (border, radius, chevron). */
  .select-field :global(.select-trigger) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    box-sizing: border-box;
    height: var(--control-h, 44px);
    min-height: 0;
    padding: 0 10px;
    border: 1px solid var(--control-border);
    border-radius: 6px;
    background: #fff;
    color: var(--ink);
    font-size: 0.9375rem;
    font-weight: 400;
    text-align: left;
  }
  .select-field.compact :global(.select-trigger) {
    min-width: 12rem;
    font-size: 0.875rem;
  }
  /* Phones: Sort and Group by share a row; let their buttons shrink. */
  @media (max-width: 700px) {
    .select-field.compact {
      min-width: 0;
    }
    .select-field.compact :global(.select-trigger) {
      min-width: 0;
    }
  }
  .select-field :global(.select-trigger:hover:not(:disabled)) {
    background: #f7f9f3;
    border-color: #4f6b4d;
  }
  .select-value {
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
  /* The list is portalled to <body>, so these are global but uniquely named. */
  :global(.select-content) {
    z-index: 60;
    min-width: var(--bits-select-anchor-width);
    max-width: min(32rem, calc(100vw - 16px));
    max-height: min(22rem, var(--bits-select-content-available-height));
    overflow: hidden;
    border: 1px solid var(--popup-border);
    border-radius: 8px;
    background: #fff;
    box-shadow: var(--popup-shadow);
    font: 0.9375rem/1.4 var(--font-body);
    color: var(--ink);
  }
  :global(.select-viewport) {
    padding: 4px;
    overscroll-behavior: contain;
  }
  :global(.select-item) {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-height: 36px;
    padding: 8px 10px;
    border-radius: 5px;
    cursor: pointer;
    outline: none;
  }
  :global(.select-item[data-highlighted]) {
    background: var(--highlight);
    color: var(--green-dark);
  }
  :global(.select-item[data-selected]) {
    font-weight: 700;
  }
  .select-count {
    margin-left: auto;
    padding-left: 12px;
    color: var(--muted);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  :global(.select-item[data-highlighted]) .select-count {
    color: inherit;
  }
  .select-check {
    flex: none;
    width: 1em;
    color: var(--green-dark);
  }
</style>
