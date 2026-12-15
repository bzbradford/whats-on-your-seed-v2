<script lang="ts">
  import { getApp } from '../lib/context';
  import { heroModeText } from '../lib/currency';
  import { scopeSitesText } from '../lib/format';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';
  import { eyebrow } from './ui/variants';

  // The page hero: the tool's title and intro, the two start buttons, the data line and
  // the short disclaimer (always shown, ?embed too, linking to the full one in the
  // footer). ?embed shrinks it to a slim banner (title, data line, disclaimer). Not
  // printed. Deviation (user decision): the decorative hero art (img.hero-art) is not
  // shipped, so the copy takes the full width.
  const app = getApp();

  // Move focus (and so the view) to the footer disclaimer without putting a fragment in
  // the address, which the URL sync owns.
  function toDisclaimer(event: MouseEvent) {
    event.preventDefault();
    document.getElementById('tool-disclaimer')?.focus();
  }
</script>

<section
  class="overflow-hidden border-b border-cream-line bg-cream text-ink print:hidden"
  aria-labelledby="page-title"
>
  <div
    class="shell pt-6.5 pb-6 phone:py-5 embed:flex embed:flex-wrap embed:items-baseline embed:gap-x-5 embed:gap-y-1 embed:py-2.5"
  >
    <div class="embed:contents">
      <p class={eyebrow({ class: 'm-0 flex items-center gap-2.5 text-brand-700 embed:hidden' })}>
        <span
          class="h-1.5 w-6 rounded-xs border border-caution-strong bg-yellow forced-colors:bg-[CanvasText]"
          aria-hidden="true"
        ></span>Seed treatment explorer
      </p>
      <h1
        id="page-title"
        class="mt-2.5 mb-3 font-heading text-[clamp(2rem,4.2vw,3.4rem)]/[1.05] font-bold tracking-tight text-brand-700 phone:text-[clamp(1.625rem,7.6vw,2.4rem)] embed:m-0 embed:text-2xl"
      >
        What’s on your seed?
      </h1>
      <p class="m-0 max-w-184 text-lg/[1.7] text-ink-muted phone:text-base/[1.65] embed:hidden">
        Get to know the ingredients in seed treatments. Explore their purpose, compare product
        facts, and connect every decision to the source.
      </p>
      <div class="mt-4 flex flex-wrap gap-2.5 phone:gap-2 embed:hidden" data-testid="hero-actions">
        <Button
          variant="solid"
          size="lg"
          data-start="products"
          onclick={() => app.start('products')}
        >
          Explore products <Icon name="arrow" />
        </Button><Button
          size="lg"
          class="bg-transparent"
          data-start="ingredients"
          onclick={() => app.start('ingredients')}
        >
          Understand ingredients <Icon name="book" />
        </Button>
      </div>
      <div
        class="mt-3.5 flex flex-wrap gap-x-5.5 gap-y-2.5 text-xs text-ink-muted phone:gap-x-3.75 phone:gap-y-1.75 embed:m-0"
      >
        <span>{scopeSitesText(app.catalog.scope.sites.length)}</span><span>
          EPA APPRIL data · saved Greenbook &amp; CDMS references
        </span><span id="hero-mode">
          {heroModeText(app.loadState, app.catalog)}
        </span>
      </div>
      <div
        class="mt-2.5 border-t border-cream-line pt-2 text-sm/[1.55] text-ink-muted embed:m-0 embed:basis-full embed:pt-1.5"
        data-testid="hero-notice"
      >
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
      </div>
    </div>
  </div>
</section>
