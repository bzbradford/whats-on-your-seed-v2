<script lang="ts">
  import { getApp } from '../lib/context';
  import { dataModeText } from '../lib/currency';
  import { scopeSitesText } from '../lib/format';

  // Above the tabs, on every tab and in ?embed: the short disclaimer (linking to the full one
  // in the footer) and the data line. Not printed: PrintHeader and the footer say it there. The
  // space below is padding here, not a margin on the tab bar: a tab switch scrolls to the bar's top.
  const app = getApp();

  // Move focus (and so the view) to the footer disclaimer (a focus target: tabindex -1)
  // without putting a fragment in the address, which the URL sync owns.
  function toDisclaimer(event: MouseEvent) {
    event.preventDefault();
    document.getElementById('tool-disclaimer')?.focus();
  }
</script>

<section
  class="pt-4 text-sm/[1.55] text-ink-muted print:hidden embed:pt-2.5"
  aria-label="About this database"
>
  <p class="m-0">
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
  </p>
  <p class="m-0 mt-1.5 flex flex-wrap gap-x-5.5 gap-y-0.5 text-xs phone:gap-x-3.75">
    <span>{scopeSitesText(app.catalog.scope.sites.length)}</span>
    <span>EPA APPRIL data · saved Greenbook &amp; CDMS references</span>
    <span id="data-mode">{dataModeText(app.loadState, app.catalog)}</span>
  </p>
</section>
