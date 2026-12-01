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
