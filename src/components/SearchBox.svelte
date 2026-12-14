<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';

  // The Explore search look (legacy `.search`): a label above, the magnifier inside the
  // box. In a tab's toolbar row (`sized`) the box is --control-h tall like the controls
  // beside it (44px; 40px in a pinned head) with the icon centred on it. Other input
  // attributes (a combobox's ARIA, `type`) pass through to the input.
  let {
    id,
    label,
    labelId,
    value = $bindable(''),
    input = $bindable(),
    sized = false,
    ...rest
  }: Omit<HTMLInputAttributes, 'value'> & {
    id: string;
    label: string;
    labelId?: string;
    value?: string;
    /** The input element (to focus it). */
    input?: HTMLInputElement;
    /** Sized to the toolbar row (--control-h). */
    sized?: boolean;
  } = $props();
</script>

<div class="search" class:sized>
  <label for={id} id={labelId}>{label}</label><span aria-hidden="true">
    <Icon name="search" />
  </span><input {id} type="search" {...rest} bind:this={input} bind:value />
</div>

<style>
  /* The box's own size and flex: `:where()` keeps them below the placing rules of the
     components that use it (IngredientsTab, ProductPicker). */
  :where(.search) {
    position: relative;
    flex: 1;
  }
  .search span {
    position: absolute;
    left: 14px;
    top: 11px;
    font-size: 21px;
    color: var(--color-control);
  }
  .search input {
    width: 100%;
    border: 1px solid var(--color-line-strong);
    border-radius: var(--radius-lg);
    padding: 13px 14px 13px 42px;
    background: var(--color-surface-raised);
    color: var(--color-ink);
  }
  @media (max-width: 700px) {
    :where(.search) {
      min-width: 220px;
    }
  }
  .search input {
    border-color: var(--color-control-strong);
    font-size: 1rem;
  }
  .search label {
    display: block;
    font-size: 0.875rem;
    font-weight: 700;
    margin-bottom: 6px;
  }
  .search span {
    top: auto;
    bottom: 9px;
    pointer-events: none;
  }
  .search input {
    padding-block: 12px;
  }
  :where(.search) {
    min-width: min(100%, 220px);
  }
  @media screen {
    .search input {
      padding-left: 44px;
      border-radius: var(--radius-lg);
      min-height: 50px;
    }
    .search span {
      left: 15px;
      bottom: 13px;
      font-size: 1rem;
      color: var(--color-brand-700);
      line-height: 1;
    }
    @media (max-width: 700px) {
      .search label {
        font-size: 0.8125rem;
      }
      .search input {
        font-size: 1rem;
        padding-right: 10px;
      }
    }
  }
  .search.sized input {
    box-sizing: border-box;
    height: var(--control-h, 44px);
    min-height: 0;
    padding-block: 0;
  }
  .search.sized > span {
    top: auto;
    bottom: 0;
    display: flex;
    align-items: center;
    height: var(--control-h, 44px);
  }
</style>
