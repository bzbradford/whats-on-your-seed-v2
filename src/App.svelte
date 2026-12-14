<script lang="ts">
  import { onMount } from 'svelte';
  import { flowKeeper, onScrollFrame, publishPinnedHeight } from './lib/sticky';
  import logo from './assets/cpn-logo-2022.png';
  import { AppState, type View } from './lib/app-state.svelte';
  import { setApp } from './lib/context';
  import { heroModeText, updateWarning } from './lib/currency';
  import { scopeSitesText } from './lib/format';
  import IconSprite from './components/IconSprite.svelte';
  import Icon, { type IconName } from './components/Icon.svelte';
  import ProductsTab from './components/ProductsTab.svelte';
  import MatrixTab from './components/MatrixTab.svelte';
  import IngredientsTab from './components/IngredientsTab.svelte';
  import GuideTab from './components/GuideTab.svelte';
  import DataTab from './components/DataTab.svelte';
  import Disclaimer from './components/Disclaimer.svelte';
  import CompareBar from './components/CompareBar.svelte';
  import DetailDialog from './components/DetailDialog.svelte';

  const app = setApp(
    new AppState({
      standalone: import.meta.env.MODE === 'standalone',
      baseUrl: import.meta.env.BASE_URL,
    }),
  );

  // Sticky stack: the tab bar pins at the top (thinner once stuck).
  let tabsEl: HTMLElement | undefined = $state();
  let tabsSentinel: HTMLElement | undefined = $state();
  let tabsStuck = $state(false);
  $effect(() => {
    if (!tabsEl || !tabsSentinel) return;
    const sentinel = tabsSentinel;
    const stopKeeper = flowKeeper(tabsEl, 'stuck');
    const height = publishPinnedHeight(tabsEl, '--tabs-h', 'stuck');
    const stopScroll = onScrollFrame(() => (tabsStuck = sentinel.getBoundingClientRect().top < 0));
    return () => {
      stopKeeper();
      height.destroy();
      stopScroll();
    };
  });

  onMount(() => {
    // URL state (url-state.ts): links reproduce the view; Back/Forward follow tabs and dialogs.
    const stopUrlSync = app.startUrlSync();
    void app.load();
    return stopUrlSync;
  });

  const TABS: { id: View; label: string; icon: IconName }[] = [
    { id: 'products', label: 'Explore products', icon: 'seed' },
    { id: 'matrix', label: 'Comparison matrix', icon: 'compare' },
    { id: 'ingredients', label: 'Ingredient guide', icon: 'flask' },
    { id: 'guide', label: 'Treatment guide', icon: 'book' },
    { id: 'data', label: 'Sources & updates', icon: 'source' },
  ];

  // 4a.5: the notice is for loading, failures and warnings only. When the catalog loads
  // normally it stays empty (an always-present live region, visually collapsed); the data
  // date sits by the result count and the details are in the footer and Sources tab.
  const warning = $derived(updateWarning(app.flags, app.status));
  const quietNotice = $derived(app.loadState === 'ready' && !warning);

  function onTabKeydown(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')];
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

  function skipToMain(event: MouseEvent) {
    event.preventDefault();
    document.getElementById('main')?.focus();
  }

  // The hero notice's link: move focus (and so the view) to the footer disclaimer without
  // putting a fragment in the address, which the URL sync owns.
  function toDisclaimer(event: MouseEvent) {
    event.preventDefault();
    document.getElementById('tool-disclaimer')?.focus();
  }
</script>

<IconSprite />
<a href="#main" class="jump" onclick={skipToMain}>Skip to database</a>
<header>
  <div class="top shell">
    <a
      class="brand"
      target="_blank"
      rel="noopener noreferrer"
      href="https://cropprotectionnetwork.org/"
      aria-label="Crop Protection Network home (opens in a new tab)"
    >
      <img
        class="brand-logo"
        src={logo}
        width="678"
        height="272"
        alt="Crop Protection Network — A Product of Land Grant Universities"
      />
    </a><span class="tag" id="build-label">Seed treatment database</span>
  </div>
</header>
<!-- Deviation (user decision): the decorative hero art (img.hero-art) is not shipped. -->
<section class="hero" aria-labelledby="page-title">
  <div class="shell">
    <div class="hero-copy">
      <small>Seed treatment explorer</small>
      <h1 id="page-title">What’s on <span>your seed?</span></h1>
      <p>
        Get to know the ingredients in seed treatments. Explore their purpose, compare product
        facts, and connect every decision to the source.
      </p>
      <div class="hero-actions" data-testid="hero-actions">
        <button class="solid" data-start="products" onclick={() => app.start('products')}>
          Explore products <Icon name="arrow" />
        </button><button
          class="secondary"
          data-start="ingredients"
          onclick={() => app.start('ingredients')}
        >
          Understand ingredients <Icon name="book" />
        </button>
      </div>
      <div class="hero-bottom">
        <span>{scopeSitesText(app.catalog.scope.sites.length)}</span><span>
          EPA APPRIL data · saved Greenbook &amp; CDMS references
        </span><span id="hero-mode">
          {heroModeText(app.loadState, app.catalog)}
        </span>
      </div>
      <div class="hero-notice" data-testid="hero-notice">
        <strong>
          Educational reference only — not a pesticide label or authorization to use a product.
        </strong>
        Registrations and restrictions change; verify the EPA registration number, current label and seed-tag
        instructions before buying, applying or planting.
        <a href="#tool-disclaimer" onclick={toDisclaimer}>Full disclaimer&nbsp;↓</a>
      </div>
    </div>
  </div>
</section>
<main class="shell" id="main" tabindex="-1">
  <div class="tabs-sentinel" aria-hidden="true" bind:this={tabsSentinel}></div>
  <div
    class="tabs"
    class:stuck={tabsStuck}
    aria-label="Database sections"
    role="tablist"
    tabindex="-1"
    bind:this={tabsEl}
    onkeydown={onTabKeydown}
  >
    {#each TABS as tab (tab.id)}
      <button
        role="tab"
        id="tab-{tab.id}"
        tabindex={app.view === tab.id ? 0 : -1}
        aria-selected={app.view === tab.id}
        aria-controls={tab.id}
        data-tab={tab.id}
        onclick={() => app.goTo(tab.id, true)}
      >
        <Icon name={tab.icon} />{tab.label}
      </button>
    {/each}
  </div>
  <!-- Nothing to say: keep the live region in the page but take no space (.sr-only). -->
  <div class="notice" class:sr-only={quietNotice} id="notice" role="status" aria-atomic="true">
    {#if app.loadState === 'loading'}
      Loading the database…
    {:else if app.loadState === 'unavailable'}
      <strong>Database connection pending</strong><span>
        The verified catalog has not been connected. No example records are being shown as live
        data. The tool will retry automatically.
      </span>
    {:else if warning}
      <strong>{warning.title}</strong><span>{warning.message}</span>
    {/if}
  </div>
  <ProductsTab />
  <MatrixTab />
  <IngredientsTab />
  <GuideTab />
  <DataTab />
</main>
<Disclaimer />
<CompareBar />
<DetailDialog />
<div class="toast" id="toast" aria-hidden="true" hidden={!app.toast.visible}>
  {app.toast.message}
</div>
<div id="a11y-status" class="sr-only" role="status" aria-atomic="true">{app.live.status}</div>
<div id="a11y-alert" class="sr-only" role="alert" aria-atomic="true">{app.live.alert}</div>

<style>
  /* ---- From the Oct 19 page styles: header, hero, tab bar, skip link, toast. */
  header {
    background: var(--color-surface-raised);
    border-top: 5px solid var(--color-brand-600);
    border-bottom: 1px solid var(--color-line);
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 140px;
    gap: 24px;
    padding-top: 12px;
    padding-bottom: 12px;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    flex: 0 1 336px;
    min-width: 0;
  }
  .brand-logo {
    display: block;
    width: 336px;
    max-width: 100%;
    height: auto;
  }
  .tag {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    border-radius: var(--radius-sm);
    padding: 9px 13px;
    background: var(--color-brand-50);
    color: var(--color-brand-600);
    text-align: center;
  }
  .hero {
    background: var(--color-brand-600);
    color: white;
    padding: 44px 0 30px;
    border-bottom: 6px solid var(--color-accent);
  }
  .hero .shell {
    position: relative;
  }
  .hero small {
    color: var(--color-yellow);
    letter-spacing: 1.8px;
    text-transform: uppercase;
    font-size: 12px;
    font-weight: 700;
  }
  .hero h1 {
    font: 700 clamp(36px, 4.6vw, 58px) / 1.1 var(--font-heading);
    margin: 12px 0 16px;
    letter-spacing: 0.2px;
  }
  .hero p {
    color: white;
    margin: 0;
    font-size: 17px;
    line-height: 1.65;
  }
  .hero-bottom {
    display: flex;
    gap: 24px;
    margin-top: 25px;
    font-size: 12px;
    color: var(--color-on-dark-muted);
  }
  /* The short disclaimer: always shown (embed too), linking to the full one in the footer. */
  .hero-notice {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--color-cream-line);
    color: var(--color-ink-muted);
    font-size: 0.875rem;
    line-height: 1.55;
  }
  .hero-notice strong {
    color: var(--color-ink);
  }
  .hero-notice a {
    color: var(--color-brand-700);
    font-weight: 700;
    white-space: nowrap;
  }
  .tabs {
    display: flex;
    gap: 25px;
    padding-top: 6px;
    border-bottom: 1px solid var(--color-line);
    margin-bottom: 24px;
  }
  .tabs button {
    border: 0;
    border-radius: 0;
    background: none;
    padding: 17px 2px 13px;
    font: 700 20px/1.4 var(--font-heading);
    border-bottom: 4px solid transparent;
  }
  .tabs button[aria-selected='true'] {
    border-bottom-color: var(--color-brand-600);
    color: var(--color-brand-600);
  }
  .toast {
    position: fixed;
    bottom: 105px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--color-brand-700);
    color: white;
    padding: 10px 20px;
    border-radius: var(--radius-lg);
    z-index: var(--z-toast);
    font-size: 13px;
  }
  .jump {
    position: absolute;
    left: 16px;
    top: -100px;
    background: var(--color-surface-raised);
    padding: 10px;
    z-index: var(--z-skip);
  }
  .jump:focus {
    top: 10px;
  }
  @media (max-width: 700px) {
    .top {
      min-height: 104px;
      gap: 10px;
      padding-top: 10px;
      padding-bottom: 10px;
    }
    .brand {
      flex-basis: 270px;
    }
    .brand-logo {
      width: 270px;
    }
    .top .tag {
      max-width: 118px;
      font-size: 9px;
      padding: 7px 9px;
      letter-spacing: 0.6px;
    }
    .hero {
      padding: 30px 0;
    }
    .hero p {
      font-size: 14px;
    }
    .hero-bottom {
      gap: 14px;
      flex-wrap: wrap;
    }
    .tabs {
      gap: 22px;
      overflow: auto;
      white-space: nowrap;
    }
    .tabs button {
      font-size: 18px;
    }
    .tag {
      font-size: 9px;
    }
  }
  @media print {
    .top,
    .hero,
    .tabs,
    .toast {
      display: none !important;
    }
  }
  @media (max-width: 420px) {
    .top {
      flex-direction: column;
      align-items: flex-start;
      gap: 0;
      padding-top: 8px;
      padding-bottom: 14px;
    }
    .brand {
      flex-basis: auto;
      width: 252px;
    }
    .brand-logo {
      width: 252px;
    }
    .top .tag {
      max-width: none;
      text-align: left;
    }
    .hero {
      padding-top: 30px;
    }
    .hero h1 {
      font-size: 38px;
    }
    .hero-bottom {
      gap: 10px 18px;
    }
    .tabs {
      gap: 18px;
    }
  }
  .jump {
    top: 0;
    transform: translateY(-150%);
    font-size: 1rem;
    border: 2px solid var(--color-brand-600);
    border-radius: var(--radius-sm);
    max-width: calc(100% - 32px);
  }
  .jump:focus {
    top: 10px;
    transform: none;
  }
  .toast {
    font-size: 0.875rem;
  }
  .hero small,
  .hero-bottom {
    font-size: 0.875rem;
  }
  .hero p {
    font-size: 1.0625rem;
  }
  .hero h1 {
    font-size: clamp(2.25rem, 4.6vw, 3.625rem);
  }
  .tag {
    font-size: 0.75rem;
  }
  .tabs {
    flex-wrap: wrap;
    gap: 8px 24px;
    overflow: visible;
    white-space: normal;
  }
  .tabs button {
    font-size: 1.25rem;
    padding-inline: 4px;
  }
  .tabs button[aria-selected='true'] {
    font-weight: 800;
  }
  .toast {
    bottom: calc(var(--comparison-clearance) + 16px);
    max-width: calc(100% - 32px);
    width: max-content;
    pointer-events: none;
  }
  @media (max-width: 700px) {
    .tabs {
      gap: 4px 16px;
      overflow: visible;
      white-space: normal;
    }
    .tabs button {
      font-size: 1.125rem;
    }
    .top .tag {
      font-size: 0.75rem;
      max-width: 160px;
    }
    .hero p {
      font-size: 1rem;
    }
  }
  @media (max-width: 420px) {
    .top .tag {
      max-width: none;
    }
    .brand {
      max-width: 100%;
    }
  }
  @media (max-height: 500px) {
    .toast {
      position: static;
      transform: none;
      margin: 16px auto;
    }
  }
  @media (forced-colors: active) {
    .tabs button[aria-selected='true'] {
      border-bottom-color: Highlight;
    }
  }
  @media print {
    .jump {
      display: none !important;
    }
  }
  @media screen {
    header {
      border-top: 4px solid var(--color-brand-600);
    }
    .top {
      min-height: 108px;
      padding-block: 12px;
      gap: 24px;
    }
    .brand {
      flex-basis: 240px;
    }
    .brand-logo {
      width: 240px;
    }
    .top .tag {
      background: transparent;
      color: var(--color-ink-muted);
      font-size: 0.75rem;
      letter-spacing: 0.12em;
      padding: 8px 0;
      max-width: none;
    }
    .hero {
      background: var(--color-cream);
      color: var(--color-ink);
      border-bottom: 1px solid var(--color-cream-line);
      padding: 0;
      overflow: hidden;
    }
    .hero .shell {
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(240px, 1fr);
      align-items: center;
      gap: 40px;
      padding-block: 38px;
    }
    .hero-copy {
      position: relative;
      z-index: 1;
    }
    .hero small {
      color: var(--color-brand-700);
      font-size: 0.75rem;
      letter-spacing: 0.13em;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .hero small::before {
      content: '';
      width: 22px;
      height: 4px;
      background: var(--color-yellow);
      border: 1px solid var(--color-caution-strong);
      border-radius: var(--radius-xs);
    }
    .hero h1 {
      color: var(--color-brand-700);
      font-size: clamp(2.5rem, 5vw, 4.4rem);
      line-height: 1.02;
      letter-spacing: -0.025em;
      margin: 16px 0 20px;
      max-width: 650px;
    }
    .hero h1 span {
      display: block;
    }
    .hero p {
      color: var(--color-ink-muted);
      font-size: 1.0625rem;
      line-height: 1.7;
    }
    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 24px;
    }
    .hero-actions button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 11px 19px;
      border-radius: var(--radius-md);
    }
    .secondary {
      background: transparent;
      border-color: var(--color-control);
      color: var(--color-brand-700);
    }
    .secondary:hover:not(:disabled) {
      background: var(--color-brand-50);
      border-color: var(--color-line-hover);
    }
    .hero-bottom {
      margin-top: 22px;
      gap: 10px 22px;
      flex-wrap: wrap;
      color: var(--color-ink-muted);
      font-size: 0.8125rem;
    }
    .hero-bottom > span {
      display: inline-flex;
      gap: 6px;
      align-items: center;
    }
    .tabs {
      padding: 16px 0;
      margin-bottom: 20px;
      gap: 8px;
      border-bottom: 0;
      display: flex;
      flex-wrap: wrap;
    }
    .tabs button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      flex: 1 1 auto;
      padding: 11px 13px;
      font: 600 1rem/1.4 var(--font-sans);
      border: 1px solid transparent;
      border-radius: var(--radius-md);
      color: var(--color-ink-muted);
      background: transparent;
    }
    .tabs button[aria-selected='true'] {
      background: var(--color-brand-700);
      color: white;
      border-color: var(--color-brand-700);
      font-weight: 700;
    }
    .tabs button:hover:not([aria-selected='true']) {
      background: var(--color-brand-50);
      border-color: var(--color-line-popup);
    }
    @media (max-width: 1100px) {
      .hero .shell {
        gap: 20px;
      }
      .tabs button {
        font-size: 0.875rem;
        padding-inline: 10px;
      }
      .tabs {
        gap: 5px;
      }
    }
    @media (max-width: 850px) {
      .hero .shell {
        grid-template-columns: minmax(0, 1.4fr) minmax(180px, 1fr);
      }
      .hero h1 {
        font-size: 3.25rem;
      }
      .tabs button {
        flex-basis: 30%;
      }
    }
    @media (max-width: 700px) {
      .top {
        min-height: 96px;
        flex-direction: row;
        align-items: center;
        padding-block: 12px;
        gap: 12px;
      }
      .brand {
        width: auto;
        flex-basis: 210px;
      }
      .brand-logo {
        width: 210px;
      }
      .top .tag {
        max-width: 115px;
        text-align: right;
        font-size: 0.625rem;
        letter-spacing: 0.08em;
      }
      .hero .shell {
        display: block;
        padding-block: 30px;
        position: relative;
      }
      .hero-copy {
        z-index: 1;
      }
      .hero h1 {
        font-size: clamp(2.4rem, 7.5vw, 3.1rem);
        max-width: 66%;
        margin-bottom: 24px;
      }
      .hero small {
        font-size: 0.625rem;
        letter-spacing: 0.1em;
      }
      .hero p {
        font-size: 1rem;
        max-width: 100%;
        line-height: 1.65;
      }
      .hero-actions {
        gap: 8px;
        margin-top: 20px;
      }
      .hero-actions button {
        font-size: 0.875rem;
        padding: 10px 13px;
        flex: 1 1 auto;
      }
      .hero-bottom {
        font-size: 0.75rem;
        gap: 7px 15px;
        margin-top: 20px;
      }
      .tabs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        padding-block: 16px;
        margin-bottom: 8px;
      }
      .tabs button {
        font-size: 0.8125rem;
        padding: 10px 7px;
        justify-content: flex-start;
        gap: 7px;
        min-height: 46px;
        line-height: 1.4;
        background: var(--color-brand-50);
        border-color: var(--color-line);
      }
      .tabs button:last-child {
        grid-column: 1/-1;
        justify-content: center;
      }
      .tabs :global(.icon) {
        width: 17px;
        height: 17px;
      }
    }
    @media (max-width: 380px) {
      .brand {
        flex-basis: 185px;
      }
      .brand-logo {
        width: 185px;
      }
      .top .tag {
        max-width: 88px;
        font-size: 0.5625rem;
      }
      .hero h1 {
        max-width: 70%;
        font-size: 2.35rem;
      }
      .hero small {
        letter-spacing: 0.04em;
      }
      .hero small::before {
        width: 14px;
      }
      .hero-actions button {
        padding-inline: 10px;
      }
      .tabs button {
        font-size: 0.75rem;
        gap: 5px;
      }
      .tabs :global(.icon) {
        width: 16px;
      }
    }
    @media (forced-colors: active) {
      .tabs button[aria-selected='true'] {
        border: 3px solid Highlight;
      }
      .hero-actions button {
        border: 1px solid CanvasText;
      }
      .hero small::before {
        background: CanvasText;
      }
    }
  }
  @media print {
    .hero-actions {
      display: none !important;
    }
  }
  /*
   * Hero (4a.2 of Phase 3c, 4a.4): full width without the art; the title on one line; a
   * shorter hero; the 01/02/03 strip is gone (the tabs say the same). The paragraph keeps
   * a readable measure: 46rem (about 740px at the default text size; rem follows the
   * reader's text size).
   */
  @media screen {
    .hero .shell {
      grid-template-columns: minmax(0, 1fr);
      padding-block: 26px 24px;
    }
    .hero h1 {
      max-width: none;
      margin: 10px 0 12px;
      font-size: clamp(2rem, 4.2vw, 3.4rem);
      line-height: 1.05;
    }
    .hero h1 span {
      display: inline;
    }
    .hero p {
      max-width: 46rem;
    }
    .hero-actions {
      margin-top: 16px;
    }
    .hero-bottom {
      margin-top: 14px;
    }
    /* The step strip used to separate hero and tabs. */
    .tabs {
      margin-top: 8px;
    }
  }
  @media screen and (max-width: 700px) {
    .hero .shell {
      padding-block: 20px;
    }
    .hero h1 {
      max-width: none;
      font-size: clamp(1.625rem, 7.6vw, 2.4rem);
      margin-bottom: 12px;
    }
    /* Tabs: one row that scrolls sideways instead of a two-column grid. */
    .tabs {
      display: flex;
      flex-wrap: nowrap;
      gap: 6px;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: thin;
      padding-block: 12px;
    }
    .tabs button,
    .tabs button:last-child {
      flex: none;
      grid-column: auto;
      justify-content: center;
    }
  }
  /* ?embed: the hero shrinks to a slim banner (title and data line only). */
  :global(html[data-view='embed']) .hero .shell {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 20px;
    padding-block: 10px;
  }
  :global(html[data-view='embed']) .hero-copy {
    display: contents;
  }
  :global(html[data-view='embed']) .hero h1 {
    margin: 0;
    font-size: 1.5rem;
  }
  :global(html[data-view='embed']) .hero small,
  :global(html[data-view='embed']) .hero p,
  :global(html[data-view='embed']) .hero-actions {
    display: none;
  }
  :global(html[data-view='embed']) .hero-bottom {
    margin: 0;
  }
  :global(html[data-view='embed']) .hero-notice {
    flex-basis: 100%;
    margin: 0;
    padding-top: 6px;
  }
  /*
   * Sticky stack (4a follow-up 4). The tab bar pins at the top and slims down once stuck;
   * its background reaches the window edges. Focus, anchors and scrollIntoView land below
   * the pinned parts via scroll-padding-top (heights from src/lib/sticky.ts).
   */
  :global(:root) {
    scroll-padding-top: calc(var(--tabs-h, 51px) + var(--head-h, 0px) + 1rem);
  }
  :global(html[data-view='embed'] body) {
    scroll-padding-top: calc(var(--tabs-h, 51px) + var(--head-h, 0px) + 1rem);
  }
  .tabs-sentinel {
    height: 0;
  }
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
      padding-block: 6px;
      border-bottom: 1px solid var(--color-line);
      margin-bottom: 14px;
    }
    .tabs.stuck button {
      min-height: 38px;
      padding-block: 6px;
    }
  }
</style>
