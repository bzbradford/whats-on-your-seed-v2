<script lang="ts" module>
  export interface SelectOption {
    value: string;
    label: string;
  }
</script>

<script lang="ts">
  import { Select } from 'bits-ui';
  import ClearButton from './ClearButton.svelte';

  // A single-choice dropdown (Bits UI Select) in the CPN field style, its label above it
  // (as the filters' are). The trigger is a combobox button named by the label and the
  // current choice ("Sort, Product name A–Z"); clicking the label focuses and opens it
  // (a Bits trigger opens on pointer-down, so the label's own click wouldn't). The list
  // supports arrow keys, Home/End and type-ahead. Used by Sort and Group by; the filters
  // are multi-selects (FilterMultiSelect). The shared field look is in
  // styles/field-controls.css. Every option needs a non-empty value: Bits treats '' as
  // "nothing selected".
  let {
    id,
    label,
    value = $bindable(),
    options,
    compact = false,
    minWidth,
    clearTo,
    class: className = '',
  }: {
    id: string;
    label: string;
    value: string;
    options: SelectOption[];
    /** A results-head control (Sort, Group by): smaller label and text. */
    compact?: boolean;
    /** The compact button's minimum width on desktop, e.g. '8rem' (default 12rem). */
    minWidth?: string;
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

  const selectedLabel = $derived(options.find((o) => o.value === value)?.label ?? '');
</script>

<div
  class="field select-field {className}"
  class:compact
  class:sized={minWidth !== undefined}
  style:--select-min-width={minWidth}
>
  <!-- Mouse only: keyboard users reach the button itself. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <label class="field-label select-label" id="{id}-label" for={id} onclick={openFromLabel}>
    {label}
  </label>
  <div class="field-control">
    <Select.Root type="single" items={options} {value} bind:open onValueChange={(v) => (value = v)}>
      <Select.Trigger
        {id}
        class="field-trigger select-trigger {changed ? 'active' : ''}"
        aria-labelledby="{id}-label {id}-value"
      >
        <span class="field-value" id="{id}-value">{selectedLabel}</span><span
          class="field-chevron"
          aria-hidden="true"
        ></span>
      </Select.Trigger>
      <Select.Portal>
        <!-- The page doesn't scroll while the list is open (Bits' scroll lock) and the list's
           own scrolling never chains to it: otherwise the sticky header the list hangs from
           pins or moves, and the list jumps with it. -->
        <Select.Content
          class="popup-panel select-content"
          sideOffset={4}
          collisionPadding={8}
          preventScroll
        >
          <Select.Viewport class="select-viewport">
            {#each options as item (item.value)}
              <Select.Item value={item.value} label={item.label} class="field-option select-item">
                {#snippet children({ selected })}
                  <span class="select-check" aria-hidden="true">
                    {selected ? '✓' : ''}
                  </span>{item.label}
                {/snippet}
              </Select.Item>
            {/each}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
    {#if changed}
      <ClearButton
        id="{id}-clear"
        label="Clear {label}"
        title="Clear {label}"
        onclear={() => {
          value = clearTo!;
          document.getElementById(id)?.focus();
        }}
      />
    {/if}
  </div>
</div>

<style>
  .select-field.compact {
    margin: 0;
  }
  .select-field.compact .select-label {
    width: auto;
    margin: 0 0 4px;
    font-size: 0.875rem;
  }
  /* A fixed height: --control-h (44px; 40px in a pinned head). */
  .select-field :global(.field-trigger) {
    box-sizing: border-box;
    height: var(--control-h, 44px);
    min-height: 0;
    padding: 0 10px;
  }
  .select-field.compact :global(.field-trigger) {
    min-width: 12rem;
    font-size: 0.875rem;
  }
  @media screen and (min-width: 701px) {
    .select-field.compact.sized :global(.field-trigger) {
      min-width: var(--select-min-width);
    }
  }
  /* Phones: Sort and Group by share a row; let their buttons shrink. */
  @media screen and (max-width: 700px) {
    .select-field.compact {
      min-width: 0;
    }
    .select-field.compact :global(.field-trigger) {
      min-width: 0;
    }
  }
  /* The list is portalled to <body>, so these are global but uniquely named. */
  :global(.select-content) {
    min-width: var(--bits-select-anchor-width);
    max-width: min(32rem, calc(100vw - 16px));
    max-height: min(22rem, var(--bits-select-content-available-height));
    overflow: hidden;
  }
  :global(.select-viewport) {
    padding: 4px;
    overscroll-behavior: contain;
  }
  :global(.select-item) {
    gap: 6px;
    outline: none;
  }
  .select-check {
    flex: none;
    width: 1em;
    color: var(--color-brand-700);
  }
</style>
