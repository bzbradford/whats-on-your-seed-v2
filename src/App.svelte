<script lang="ts">
  import { Toolbar } from '@cpn/ui';
  import { flushSync, onMount } from 'svelte';
  import { AppState } from './lib/app-state.svelte';
  import { setApp } from './lib/context';
  import { updateWarning } from './lib/currency';
  import { watchPrinting } from './lib/print';
  import { showsToolbar } from './lib/tools-site';
  import IconSprite from './components/IconSprite.svelte';
  import AppHeader from './components/AppHeader.svelte';
  import PrintHeader from './components/PrintHeader.svelte';
  import Hero from './components/Hero.svelte';
  import TabBar from './components/TabBar.svelte';
  import ToolNotes from './components/ToolNotes.svelte';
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

  onMount(() => {
    // URL state (url-state.ts): links reproduce the view; Back/Forward follow tabs and dialogs.
    const stopUrlSync = app.startUrlSync();
    const stopPrinting = watchPrinting(window, setPrinting);
    void app.load();
    return () => {
      stopUrlSync();
      stopPrinting();
    };
  });

  // The notice is for loading, failures and warnings only. When the catalog loads
  // normally it stays empty (an always-present live region, visually collapsed); the data
  // date sits by the result count and the details are in the footer and Sources tab.
  const warning = $derived(updateWarning(app.flags, app.status));
  const quietNotice = $derived(app.loadState === 'ready' && !warning);

  // Drawn before the browser lays out the printed pages.
  const setPrinting = (on: boolean) => flushSync(() => app.setPrinting(on));

  function skipToMain(event: MouseEvent) {
    event.preventDefault();
    document.getElementById('main')?.focus();
  }
</script>

<IconSprite />
<!-- Skip link: above the page until focused. -->
<a
  href="#main"
  class="absolute top-0 left-4 z-(--z-skip) max-w-[calc(100%-32px)] translate-y-[-150%] rounded-sm border-2 border-brand-600 bg-surface-raised p-2.5 text-base focus:top-2.5 focus:translate-y-0 print:hidden"
  onclick={skipToMain}
>
  Skip to database
</a>
{#if showsToolbar(location.pathname, import.meta.env.DEV)}
  <Toolbar current="seed" />
{:else}
  <AppHeader toolName="Seed treatment database" />
{/if}
<Hero />
<main class="shell" id="main" tabindex="-1">
  <PrintHeader />
  <ToolNotes />
  <TabBar />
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
<!-- Above the compare tray; in short windows (landscape phones) in the flow instead. -->
<div
  class="pointer-events-none fixed bottom-[calc(var(--comparison-clearance)+16px)] left-1/2 z-(--z-toast) w-max max-w-[calc(100%-32px)] -translate-x-1/2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm text-white print:hidden [@media(max-height:500px)]:static [@media(max-height:500px)]:mx-auto [@media(max-height:500px)]:my-4 [@media(max-height:500px)]:translate-x-0"
  id="toast"
  aria-hidden="true"
  hidden={!app.toast.visible}
>
  {app.toast.message}
</div>
<div id="a11y-status" class="sr-only" role="status" aria-atomic="true">{app.live.status}</div>
<div id="a11y-alert" class="sr-only" role="alert" aria-atomic="true">{app.live.alert}</div>
