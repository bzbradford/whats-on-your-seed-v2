<script lang="ts">
  import { onMount } from 'svelte';
  import { getApp } from '../lib/context';
  import type { View } from '../lib/app-state.svelte';
  import { revealTab } from '../lib/page-dom';
  import { flowKeeper, onScrollFrame, publishPinnedHeight } from '../lib/sticky';
  import Icon, { type IconName } from './Icon.svelte';

  // The five tabs (a WAI-ARIA tablist: arrow keys, Home and End move and switch). Sticky
  // stack: the bar pins at the top at every width, thinner once stuck (class `stuck`,
  // judged from the zero-height sentinel above it); its pinned height is --tabs-h. Wraps
  // on wider screens; one row that scrolls sideways on phones. Not printed.
  const app = getApp();

  const TABS: { id: View; label: string; icon: IconName }[] = [
    { id: 'products', label: 'Explore products', icon: 'seed' },
    { id: 'matrix', label: 'Comparison matrix', icon: 'compare' },
    { id: 'ingredients', label: 'Ingredient guide', icon: 'flask' },
    { id: 'guide', label: 'Treatment guide', icon: 'book' },
    { id: 'data', label: 'Sources & updates', icon: 'source' },
  ];

  let bar: HTMLElement | undefined = $state();
  let sentinel: HTMLElement | undefined = $state();
  let stuck = $state(false);
  $effect(() => {
    if (!bar || !sentinel) return;
    const mark = sentinel;
    const stopKeeper = flowKeeper(bar, 'stuck');
    const height = publishPinnedHeight(bar, '--tabs-h', 'stuck');
    const stopScroll = onScrollFrame(() => (stuck = mark.getBoundingClientRect().top < 0));
    return () => {
      stopKeeper();
      height.destroy();
      stopScroll();
    };
  });

  // A link to a later tab: scroll the phone row to it (tab switches do this in goTo).
  onMount(() => revealTab(app.view));

  function onKeydown(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...(bar?.querySelectorAll<HTMLButtonElement>('[role=tab]') ?? [])];
    let index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    index =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? buttons.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    void app.goTo(buttons[index].dataset.tab!);
    buttons[index].focus();
  }
</script>

<!-- page-dom.ts finds the sentinel by its data attribute (the tab switch's scroll jump). -->
<div class="h-0" data-tabs-sentinel aria-hidden="true" bind:this={sentinel}></div>
<div
  class={[
    'tabs mt-2 flex flex-wrap gap-2 print:hidden tablet:gap-1.25',
    'phone:scrollbar-thin phone:flex-nowrap phone:gap-1.5 phone:overflow-x-auto phone:overscroll-x-contain',
    stuck ? 'mb-3.5 py-1.5' : 'mb-5 py-4 phone:mb-2 phone:py-3',
  ]}
  class:stuck
  aria-label="Database sections"
  role="tablist"
  tabindex="-1"
  bind:this={bar}
  onkeydown={onKeydown}
>
  {#each TABS as tab (tab.id)}
    {@const selected = app.view === tab.id}
    <button
      role="tab"
      id="tab-{tab.id}"
      class={[
        'inline-flex flex-auto items-center justify-center gap-2 rounded-md border px-3.25 text-base/[1.4]',
        'tablet:px-2.5 tablet:text-sm desktop:max-[850px]:basis-[30%]',
        'phone:flex-none phone:gap-1.75 phone:px-1.75 phone:[&_.icon]:size-4.25',
        stuck ? 'min-h-9.5 py-1.5' : 'py-2.75 phone:min-h-11.5 phone:py-2.5',
        selected
          ? 'border-brand-700 bg-brand-700 font-bold text-white forced-colors:border-3 forced-colors:border-[Highlight]'
          : 'border-transparent font-semibold text-ink-muted hover:border-line-popup hover:bg-brand-50 phone:border-line phone:bg-brand-50',
      ]}
      tabindex={selected ? 0 : -1}
      aria-selected={selected}
      aria-controls={tab.id}
      data-tab={tab.id}
      onclick={() => app.goTo(tab.id, true)}
    >
      <Icon name={tab.icon} />{tab.label}
    </button>
  {/each}
</div>

<style>
  /* Sticky stack: pinned at the top; the background reaches the window edges. */
  @media screen {
    .tabs {
      position: sticky;
      top: 0;
      z-index: var(--z-tabs);
      background: var(--color-surface);
      box-shadow: 0 0 0 100vmax var(--color-surface);
      clip-path: inset(0 -100vmax);
    }
    .tabs.stuck {
      border-bottom: 1px solid var(--color-line);
    }
  }
</style>
