<script lang="ts">
  import { getApp } from '../lib/context';
  import { SITE_URL, epaDataAsOf } from '../lib/currency';
  import { appliedFilters, defaultEnd } from '../lib/filters';
  import { fmt } from '../lib/format';
  import { appliedIngredientFilters } from '../lib/ingredients';
  import { viewLink } from '../lib/print';
  import { VIEW_LABELS } from '../lib/url-state';

  // On paper only, above every tab: what the printout is, its dates, the filters in use and
  // a link that reopens the view. A printed dialog has its own notice instead (base.css
  // hides <main> then).
  const app = getApp();
  const filters = $derived(
    app.loadState !== 'ready'
      ? []
      : app.view === 'products'
        ? appliedFilters(app.filters, defaultEnd(app.catalog))
        : app.view === 'ingredients'
          ? appliedIngredientFilters(app.ingredientFilters)
          : [],
  );
  const dates = $derived(
    'Printed ' +
      fmt(app.today) +
      (app.loadState === 'ready' ? ' · EPA data as of ' + fmt(epaDataAsOf(app.catalog)) : ''),
  );
  const link = $derived(viewLink(SITE_URL, app.urlQuery));
</script>

<div
  class="mb-[10pt] hidden border-b-2 border-brand-700 py-[6pt] text-[9pt]/[1.5] text-ink print:block"
  data-testid="print-header"
>
  <p class="m-0 font-bold">What’s on Your Seed? · Crop Protection Network</p>
  <h2 class="m-0 font-heading text-[18pt]/[1.3] font-bold text-brand-700">
    {VIEW_LABELS[app.view]}
  </h2>
  <p class="m-0">
    {dates}
  </p>
  {#if filters.length}<p class="m-0">
      <strong>Filters:</strong>
      {filters.map((f) => f.label).join('; ')}
    </p>{/if}
  <p class="m-0 wrap-anywhere">
    <strong>Open this view:</strong>
    <a href={link} target="_blank" rel="noopener noreferrer">{link}</a>
  </p>
</div>
