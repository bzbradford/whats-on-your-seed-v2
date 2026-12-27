<script lang="ts">
  import { TitleBand } from '@cpn/ui';
  import { getApp } from '../lib/context';
  import { heroModeText } from '../lib/currency';
  import { scopeSitesText } from '../lib/format';
  import { getViewMode } from '../lib/view-mode';

  // The page hero: the tool's title and intro (the CPN tools' shared title band, in cream), the
  // short disclaimer (always shown, ?embed too, linking to the full one in the footer) and the
  // data line. No start buttons: the tabs sit right below. ?embed shrinks it to a slim banner:
  // the title with the data line beside it, the disclaimer below. Not printed.
  const app = getApp();
  const embedded = getViewMode(location.search) === 'embed';
  const TITLE = 'What’s on your seed?';

  // Move focus (and so the view) to the footer disclaimer (a focus target: tabindex -1)
  // without putting a fragment in the address, which the URL sync owns.
  function toDisclaimer(event: MouseEvent) {
    event.preventDefault();
    document.getElementById('tool-disclaimer')?.focus();
  }
</script>

{#snippet disclaimer()}
  <strong class="text-ink">
    Educational reference only — not a pesticide label or authorization to use a product.
  </strong>
  Registrations and restrictions change; verify the EPA registration number, current label and seed-tag
  instructions before buying, applying or planting.
  <a
    class="font-bold whitespace-nowrap text-brand-700"
    href="#tool-disclaimer"
    onclick={toDisclaimer}
  >
    Full disclaimer&nbsp;↓
  </a>
{/snippet}

{#snippet dataLine()}
  <span>{scopeSitesText(app.catalog.scope.sites.length)}</span><span>
    EPA APPRIL data · saved Greenbook &amp; CDMS references
  </span><span id="hero-mode">
    {heroModeText(app.loadState, app.catalog)}
  </span>
{/snippet}

<section class="hero print:hidden" aria-label={TITLE}>
  {#if embedded}
    <div class="border-b border-cream-line bg-cream">
      <div class="shell flex flex-wrap items-baseline gap-x-5 gap-y-1 py-2.5">
        <h1 class="font-heading text-2xl font-bold tracking-tight text-brand-700">{TITLE}</h1>
        <div
          class="flex flex-wrap gap-x-5.5 gap-y-2.5 text-xs text-ink-muted phone:gap-x-3.75 phone:gap-y-1.75"
        >
          {@render dataLine()}
        </div>
        <div
          class="basis-full border-t border-cream-line pt-1.5 text-sm/[1.55] text-ink-muted"
          data-testid="hero-notice"
        >
          {@render disclaimer()}
        </div>
      </div>
    </div>
  {:else}
    <TitleBand
      tone="cream"
      title={TITLE}
      intro="Get to know the ingredients in seed treatments. Explore their purpose, compare product facts, and connect every decision to the source."
    >
      <div
        class="mt-4 border-t border-cream-line pt-2 text-sm/[1.55] text-ink-muted"
        data-testid="hero-notice"
      >
        {@render disclaimer()}
      </div>
      <div
        class="mt-3.5 flex flex-wrap gap-x-5.5 gap-y-2.5 text-xs text-ink-muted phone:gap-x-3.75 phone:gap-y-1.75"
      >
        {@render dataLine()}
      </div>
    </TitleBand>
  {/if}
</section>

<style>
  /* The band's content lines up with this app's narrower page (.shell in base.css) */
  .hero {
    --container-page: 1320px;
  }
  .hero :global(.band > .inner) {
    padding-inline: 40px;
  }
  @media screen and (max-width: 1100px) {
    .hero :global(.band > .inner) {
      padding-inline: 28px;
    }
  }
  @media screen and (max-width: 700px) {
    .hero :global(.band > .inner) {
      padding-inline: 20px;
    }
  }
  @media screen and (max-width: 380px) {
    .hero :global(.band > .inner) {
      padding-inline: 16px;
    }
  }
</style>
