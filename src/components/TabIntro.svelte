<script lang="ts">
  import type { Snippet } from 'svelte';

  // A tab's header (all five tabs): title and short intro, with the tab's actions (Print
  // this view …) to the right, or below on phones. The intro is `intro` text or, when it
  // needs markup, the children. `titleId` names the heading (`focusTitle` also makes it a
  // focus target, as the matrix's). Hidden in print unless `printed` (the matrix keeps its
  // title on paper).
  let {
    title,
    intro,
    titleId,
    focusTitle = false,
    printed = false,
    actions,
    children,
  }: {
    title: string;
    intro?: string;
    titleId?: string;
    focusTitle?: boolean;
    printed?: boolean;
    actions?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<div
  class={[
    'mb-5.5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 phone:mb-4.5',
    !printed && 'print:hidden',
  ]}
>
  <div class="min-w-0">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (only ever -1: a focus target) -->
    <h2
      id={titleId}
      tabindex={focusTitle ? -1 : undefined}
      class="mt-0 mb-1.75 font-heading text-3xl font-bold text-brand-700 print:text-[21pt]"
    >
      {title}
    </h2>
    <p class="m-0 text-base text-ink-muted phone:text-sm">
      {#if children}{@render children()}{:else}{intro}{/if}
    </p>
  </div>
  {#if actions}<div
      class="flex flex-wrap gap-2 print:hidden phone:w-full phone:flex-nowrap phone:*:min-w-0 phone:*:flex-[0_1_calc(50%-4px)] phone:*:px-2.5 phone:*:text-center phone:*:text-balance"
    >
      {@render actions()}
    </div>{/if}
</div>
