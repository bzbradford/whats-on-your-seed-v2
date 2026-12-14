<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { twMerge } from 'tailwind-merge';
  import Icon from './Icon.svelte';

  // The Explore search look: a label above (the field label's look), the magnifier inside
  // the box. In a tab's toolbar row (`sized`) the box is --control-h tall like the controls
  // beside it (44px; 40px in a pinned head) with the icon centred on it. Other input
  // attributes (a combobox's ARIA, `type`) pass through to the input. The root keeps the
  // class `search`: tab toolbars place it and PinnedHead hides its label while pinned.
  let {
    id,
    label,
    labelId,
    value = $bindable(''),
    input = $bindable(),
    sized = false,
    class: className = '',
    ...rest
  }: Omit<HTMLInputAttributes, 'value' | 'class'> & {
    id: string;
    label: string;
    labelId?: string;
    value?: string;
    /** The input element (to focus it). */
    input?: HTMLInputElement;
    /** Sized to the toolbar row (--control-h). */
    sized?: boolean;
    /** Classes on the root (merged last: layout, e.g. `min-w-0`). */
    class?: string;
  } = $props();
</script>

<div class={twMerge('search relative min-w-[min(100%,220px)] flex-1', className)}>
  <label class="field-label mb-1.5" for={id} id={labelId}>{label}</label><span
    class={[
      'pointer-events-none absolute left-3.75 text-base/none text-brand-700',
      sized ? 'bottom-0 flex h-(--control-h) items-center' : 'bottom-3.25',
    ]}
    aria-hidden="true"
  >
    <Icon name="search" />
  </span><input
    {id}
    type="search"
    {...rest}
    class={[
      'w-full rounded-lg border border-control-strong bg-surface-raised pr-3.5 pl-11 text-base',
      'text-ink phone:pr-2.5',
      sized ? 'h-(--control-h) min-h-0 py-0' : 'min-h-12.5 py-3',
    ]}
    bind:this={input}
    bind:value
  />
</div>
