<script lang="ts">
  import { browserClipboard, COPY_MESSAGES, copyText, selectText } from '../lib/clipboard';
  import { getApp } from '../lib/context';
  import {
    UPDATE_WORKFLOW_URL,
    aboutDatesText,
    aboutUpdateModeText,
    citationText,
    automaticUpdatesText,
    catalogLastChanged,
    currencySummary,
    epaDataAsOf,
    historyRows,
    importedAt,
    updateWarning,
  } from '../lib/currency';
  import { SIGNAL_VALUES, SIGNAL_WORDING, signalTone } from '../lib/product-facts';
  import { count, fmt, numberWord } from '../lib/format';
  import { MAX_COMPARE } from '../lib/compare';
  import { exploreCount, technologyLinks } from '../lib/guide';
  import ExploreTag from './ExploreTag.svelte';
  import ExtLink from './ExtLink.svelte';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';
  import Callout from './ui/Callout.svelte';
  import Card from './ui/Card.svelte';
  import { eyebrow, factList, signalBadgeTone } from './ui/variants';

  // Sources & updates, as linkable sections (ids in SOURCES_SECTIONS): a summary first,
  // then the details. Counts by site, signal word and technology open Explore products.
  const app = getApp();
  const ready = $derived(app.loadState === 'ready');
  const m = $derived(app.catalog.meta);
  const a = $derived(m.audit || {});
  const warning = $derived(updateWarning(app.flags, app.status));
  const history = $derived(historyRows(app.history?.updates ?? []));
  const summary = $derived(currencySummary(app.catalog, app.status));
  const technologies = $derived(ready ? technologyLinks(app.catalog) : []);
  const signalKeys = $derived(
    SIGNAL_VALUES.filter((key) => a.signal_word_counts?.[key] !== undefined),
  );

  // The figure tiles (At a glance, Coverage): a highlighted box each, the value large.
  const tilesClass = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3';
  const tileValueClass = 'block font-heading text-2xl/tight font-bold text-brand-700';
  const tileNoteClass = 'mt-0.5 block text-xs/[1.45] text-ink-muted';
  const facts = factList({ strong: true });
  const tagRowClass = 'flex flex-wrap items-center gap-1.5';

  let citationEl: HTMLElement | undefined = $state();
  async function copyCitation() {
    const text = citationText(app.catalog);
    if (await copyText(text, browserClipboard())) app.showToast(COPY_MESSAGES.copied);
    else {
      if (citationEl) selectText(citationEl);
      app.showToast(COPY_MESSAGES.blocked);
    }
  }
</script>

<Card as="section" class="doc-section" id="sources-summary" aria-labelledby="sources-summary-title">
  <h3 id="sources-summary-title">At a glance</h3>
  {#if warning}
    <Callout as="p" class="mt-0 mb-3.5">
      <strong class="phone:mb-1 phone:block">{warning.title}</strong>
      {warning.message}
    </Callout>
  {/if}
  {#if ready}
    <dl class={['m-0 mb-3.5', tilesClass]}>
      {#each summary as tile (tile.label)}
        <Callout tone="brand">
          <dt class={eyebrow()}>{tile.label}</dt>
          <dd class="m-0 mt-0.5">
            <span class={tileValueClass}>{tile.value}</span>
            <span class={tileNoteClass}>{tile.note}</span>
          </dd>
        </Callout>
      {/each}
    </dl>
  {/if}
  <p class="m-0 flex flex-wrap gap-x-4.5 gap-y-1.5 text-sm print:hidden">
    <a href="#sources-currency">Update history</a>
    <a href="#sources-sites">Products by site</a>
    <a href="#sources-cite">How to cite</a>
    <ExtLink
      url={app.status?.scheduler?.workflow_url || UPDATE_WORKFLOW_URL}
      text="View source update runs"
    />
  </p>
</Card>

<!--
  Brought forward from the later (master-era) UI: About, dates and citation. The Oct 19
  reference has no About section; these panels sit in Sources & updates. The usage steps
  are reworded for the Oct 19 tabs and controls.
-->
<Card as="section" class="doc-section" id="sources-about" aria-labelledby="sources-about-title">
  <h3 id="sources-about-title">About this tool and how to use it</h3>
  <p>
    <strong>What it is and who it is for.</strong> What’s on Your Seed? is an interactive product-identification
    and education resource for people who grow crops, advise farmers, teach, or work with seed treatments.
    Its purpose is to help users understand what is in a product and compare reported product facts.
  </p>
  <p>
    <strong>How it works.</strong> The catalog uses EPA’s APPRIL Excel export to identify active registrations
    matching the seed-treatment sites listed in the crop filter. Records retain their full EPA registration
    numbers. Ingredient classifications and guidance come from separately identified references; saved
    Greenbook and CDMS references are distinguished from EPA data.
  </p>
  <p>
    Stored-grain products are excluded. Crop groups are not expanded into unverified uses. Missing
    ingredient information is flagged for review. Federal registration does not establish state
    approval.
  </p>
  <h4>How to use it</h4>
  <ol class="my-4 list-decimal pl-10 *:text-ink">
    <li>
      Search a product name, ingredient, or EPA number in <strong>Explore products</strong>. Narrow
      results by crop, purpose, technology, resistance groups, hazards, company, and dates.
    </li>
    <li>
      Read the ingredients and source notes. Select a product name for the full product record, or
      follow its label link.
    </li>
    <li>
      Select <strong>Compare</strong> on up to {numberWord(MAX_COMPARE)} products, then open the
      <strong>Comparison matrix</strong>. Exports sit beside the product search; the matrix has its
      own export and print.
    </li>
    <li>
      Open the <strong>Ingredient guide</strong>, <strong>Treatment guide</strong>, and
      <strong>Sources &amp; updates</strong> for ingredient information, treatment types, signal words,
      warnings, and source details.
    </li>
  </ol>
</Card>

<!--
  Intentional deviation (PLAN.md Phase 3): legacy's "Automatic source checks" panel
  showed the last EPA check and a 48-hour staleness warning. Checks no longer commit,
  so this panel shows the EPA data date, when the catalog last changed, and the
  update history instead.
-->
<Card
  as="section"
  class="doc-section"
  id="sources-currency"
  aria-labelledby="sources-currency-title"
>
  <h3 id="sources-currency-title">Data currency &amp; update history</h3>
  <p>
    An automated job checks EPA’s published Excel export weekly, on Mondays at <strong>
      6:30 a.m. America/Chicago
    </strong>, and publishes a new catalog only when the data have changed. A schedule being
    configured does not establish that a run has succeeded.
  </p>
  <dl class={facts.root({ class: 'mb-3.5' })}>
    <dt class={facts.term()}>EPA data as of</dt>
    <dd class={facts.value()}>{fmt(epaDataAsOf(app.catalog))} (EPA workbook created)</dd>
    <dt class={facts.term()}>Catalog last changed</dt>
    <dd class={facts.value()}>{fmt(catalogLastChanged(app.catalog, app.status))}</dd>
  </dl>
  <p>{aboutDatesText(app.catalog, app.status)}</p>
  <p>{aboutUpdateModeText(app.standalone)}</p>
  <p>
    {app.flags.usingEmbeddedSnapshot
      ? 'The embedded snapshot is displayed. This download checks the published catalog when online and every five minutes while open.'
      : app.status?.message || 'No published update status is recorded in this copy.'}
  </p>
  <h4 id="sources-history-title">Update history</h4>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="table-scroll"
    role="region"
    aria-label="Catalog update history; scroll to view all columns"
    tabindex="0"
  >
    <table class="doc-table">
      <caption class="sr-only">Published catalog updates, newest first</caption>
      <thead>
        <tr>
          <th scope="col">Published</th><th scope="col">Result</th><th scope="col">
            EPA workbook created
          </th><th scope="col">Records</th>
        </tr>
      </thead>
      <tbody>
        {#each history as h (h.key)}
          <tr>
            <th scope="row">{h.date}</th><td>{h.outcome}</td><td>{h.workbook}</td><td
              class="whitespace-nowrap"
            >
              {h.counts}
            </td>
          </tr>
        {:else}
          <tr><td colspan="4">No update history is recorded in this copy.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="small muted">
    The history lists published catalog changes. Weeks in which EPA’s export did not change are not
    listed; the update runs record every check. EPA registration does not establish state approval.
  </p>
  <p>
    <ExtLink
      url={app.status?.scheduler?.workflow_url || UPDATE_WORKFLOW_URL}
      text="View source update runs"
    />
  </p>
</Card>

<Card
  as="section"
  class="doc-section"
  id="sources-coverage"
  aria-labelledby="sources-coverage-title"
>
  <h3 id="sources-coverage-title">Coverage of the supplied EPA export</h3>
  <div class={['my-4.5', tilesClass]}>
    <Callout tone="brand">
      <strong class={tileValueClass}>{app.catalog.products.length.toLocaleString()}</strong><small
        class={tileNoteClass}
      >
        Active registrations included
      </small>
    </Callout>
    <Callout tone="brand">
      <strong class={tileValueClass}>{a.row_count?.toLocaleString() || '—'}</strong><small
        class={tileNoteClass}
      >
        Source rows checked
      </small>
    </Callout>
    <Callout tone="brand">
      <strong class={tileValueClass}>{a.excluded_records?.length ?? '—'}</strong><small
        class={tileNoteClass}
      >
        Stored-grain / cutoff exclusions
      </small>
    </Callout>
    <Callout tone="brand">
      <strong class={tileValueClass}>{a.distinct_ingredients ?? '—'}</strong><small
        class={tileNoteClass}
      >
        Distinct EPA ingredient codes
      </small>
    </Callout>
  </div>
  <p>{m.coverage_note || 'No EPA catalog is connected.'}</p>
  <p>{a.currency_note || ''}</p>
</Card>

<Card as="section" class="doc-section" id="sources-sites" aria-labelledby="sources-sites-title">
  <h3 id="sources-sites-title">Products by requested site</h3>
  <p>A registration can appear under several sites. Counts overlap and should not be added.</p>
  {#if ready}<p class="small muted">Select a site to see its products in Explore.</p>{/if}
  <table class="doc-table max-w-160">
    <caption class="sr-only">Included registrations by EPA site</caption>
    <thead>
      <tr>
        <th scope="col">EPA site</th><th scope="col" class="text-right">Included registrations</th>
      </tr>
    </thead>
    <tbody>
      {#each app.catalog.scope.sites as site (site)}
        <tr>
          <th scope="row">
            {#if ready}<ExploreTag
                label={site}
                patch={{ sites: [site] }}
                variant="text"
              />{:else}{site}{/if}
          </th>
          <td class="text-right tabular-nums">
            {a.counts_by_site?.[site]?.toLocaleString() ?? '—'}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</Card>

<Card as="section" class="doc-section" id="sources-signals" aria-labelledby="sources-signals-title">
  <h3 id="sources-signals-title">Signal words &amp; classification coverage</h3>
  {#if ready && signalKeys.length}
    <p class={tagRowClass}>
      {#each signalKeys as key (key)}<ExploreTag
          label={SIGNAL_WORDING[key].text}
          patch={{ signal: [key] }}
          count={exploreCount(app.catalog, { signal: [key] })}
          tone={signalBadgeTone(signalTone(key))}
        />{/each}<ExploreTag
        label="Restricted-use flag: Yes"
        patch={{ rup: ['yes'] }}
        count={exploreCount(app.catalog, { rup: ['yes'] })}
        tone="caution"
      />
    </p>
  {/if}
  {#if !ready || !signalKeys.length}<p>
      Restricted-use flag Yes: {a.restricted_use_products ?? 'Unknown'}.
    </p>{/if}
  <p>
    Signal words and restricted-use flags refresh from each product’s own EPA row. Current label
    contents are not automatically extracted. FRAC/IRAC references and the fact sheet have a
    separate editorial review date: {fmt(app.catalog.education?.reviewed_on)}.
  </p>
  <p class="flex flex-wrap items-center gap-x-4.5 gap-y-2 print:hidden">
    <Button data-tab="guide" onclick={() => app.goTo('guide', true)}>
      <Icon name="book" />Open treatment guide
    </Button>
    <a href="#guide-signals">Signal words in the treatment guide</a>
  </p>
</Card>

<Card
  as="section"
  class="doc-section"
  id="sources-connections"
  aria-labelledby="sources-connections-title"
>
  <h3 id="sources-connections-title">Source dates &amp; connections</h3>
  <dl class={facts.root({ class: 'mb-3.5' })}>
    <dt class={facts.term()}>EPA source</dt>
    <dd class={facts.value()}>{m.source_acquisition || 'Not connected'}</dd>
    <dt class={facts.term()}>Workbook created</dt>
    <dd class={facts.value()}>{fmt(m.source_snapshot_date)}</dd>
    <dt class={facts.term()}>Imported</dt>
    <dd class={facts.value()}>{fmt(importedAt(app.catalog))}</dd>
    <dt class={facts.term()}>Catalog last changed</dt>
    <dd class={facts.value()}>{fmt(catalogLastChanged(app.catalog, app.status))}</dd>
    <dt class={facts.term()}>Greenbook</dt>
    <dd class={facts.value()}>
      {m.greenbook?.state || 'Not connected'} · {count(
        m.greenbook?.matched || 0,
        'match',
        'matches',
      )}
    </dd>
    <dt class={facts.term()}>CDMS / TELUS</dt>
    <dd class={facts.value()}>
      {m.cdms?.state || 'Not connected'} · {count(m.cdms?.matched || 0, 'match', 'matches')}
    </dd>
    <dt class={facts.term()}>Automatic updates</dt>
    <dd class={facts.value()}>
      {automaticUpdatesText(app.catalog, app.standalone, app.flags.usingEmbeddedSnapshot)}
    </dd>
  </dl>
  <p>
    Saved Greenbook and CDMS references retain their original dates. They do not override the EPA
    formulation or prove current availability.
  </p>
  <p>
    <ExtLink
      url="https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx"
      text="Official EPA workbook"
    /> · <ExtLink url="https://www.greenbook.net/" text="Greenbook" /> · <ExtLink
      url="https://www.cdms.net/LabelsSDS/home"
      text="CDMS"
    />
  </p>
</Card>

<Card as="section" class="doc-section" id="sources-scope" aria-labelledby="sources-scope-title">
  <h3 id="sources-scope-title">Scope &amp; ingredient quality</h3>
  <dl class={facts.root({ class: 'mb-3.5' })}>
    <dt class={facts.term()}>Status group</dt>
    <dd class={facts.value()}>Active Products (export: Active)</dd>
    <dt class={facts.term()}>Status-date start</dt>
    <dd class={facts.value()}>Blank / no lower limit</dd>
    <dt class={facts.term()}>Status-date end</dt>
    <dd class={facts.value()}>{fmt(m.status_date_end)}</dd>
    <dt class={facts.term()}>Base-product formulations</dt>
    <dd class={facts.value()}>{count(a.base_linked_formulations ?? 0, 'distributor record')}</dd>
    <dt class={facts.term()}>Missing formulations</dt>
    <dd class={facts.value()}>{a.missing_formulation_products ?? 0}</dd>
    <dt class={facts.term()}>Missing percentage</dt>
    <dd class={facts.value()}>{count(a.missing_percent_products ?? 0, 'record')}</dd>
  </dl>
  <p>
    All {count(app.catalog.scope.sites.length, 'site name')} are matched exactly, ignoring capitalization
    and extra spaces. Crop groups are not expanded. Stored-grain products are excluded; records with missing
    ingredients are clearly flagged for review.
  </p>
  <p>
    Distributor records keep their full EPA numbers. Where their AIS field is blank, related
    base-product ingredients are identified separately. Distributor use claims can be narrower;
    verify the distributor label.
  </p>
  <p>
    <ExtLink
      url="https://www.epa.gov/pesticide-registration/pesticide-registration-manual-chapter-9-supplemental-distribution-registered"
      text="EPA distributor-product guidance"
    />
  </p>
</Card>

<Card as="section" class="doc-section" id="sources-updates" aria-labelledby="sources-updates-title">
  <h3 id="sources-updates-title">Automatic EPA updates</h3>
  <p>
    The supplied updater downloads the official APPRIL workbook, checks the entire export, applies
    the 14-site scope and exclusions, and publishes a new catalog with change history.
  </p>
  <p>
    The GitHub source job checks weekly, on Mondays at 6:30 a.m. America/Chicago, downloads the
    workbook only when EPA has changed it, and records additions, changes, and removals from the
    scoped catalog. Changes become available after EPA publishes them in this export. Older or
    incomplete workbooks and unexpectedly large removals stop publication. A failed check preserves
    the previous catalog.
  </p>
  <p>
    New downloads check GitHub for published data when opened online and every five minutes while
    open, with an embedded snapshot for offline use. Older downloads remain fixed snapshots. <strong>
      CPN hosting is separate:
    </strong> the CPN website must be connected to the published files; the hosted interface checks its
    published data every five minutes.
  </p>
</Card>

<Card
  as="section"
  class="doc-section"
  id="sources-products"
  aria-labelledby="sources-products-title"
>
  <h3 id="sources-products-title">Products &amp; technologies</h3>
  <p>
    The list includes every matching registration in the export, including distributor products and
    other technologies indexed under the requested sites. It is not limited by brand name or a
    hand-selected product list.
  </p>
  {#if technologies.length}
    <p class={tagRowClass}>
      <span class="small muted">EPA pesticide types (Explore’s Technology filter):</span>
      {#each technologies as t (t.label)}<ExploreTag
          label={t.label}
          patch={t.patch}
          count={t.count}
        />{/each}
    </p>
  {/if}
  <p>
    EPA product categories describe the registered product; the ingredient guide uses separately
    reviewed classifications. Unreviewed ingredients remain unclassified. Commercial package
    composition still needs its own manufacturer evidence.
  </p>
  <p>
    Percentages retain the EPA values and source basis; they are not application rates or efficacy
    scores.
  </p>
</Card>

<Card as="section" class="doc-section" id="sources-cite" aria-labelledby="sources-cite-title">
  <h3 id="sources-cite-title">How to cite this tool</h3>
  <Callout tone="brand" class="flex flex-wrap items-start gap-3">
    <p
      class="m-0 flex-[1_1_22rem] wrap-anywhere text-ink"
      id="tool-citation"
      bind:this={citationEl}
    >
      {citationText(app.catalog)}
    </p>
    <Button
      size="sm"
      class="flex-none print:hidden phone:w-full"
      id="copy-citation"
      onclick={copyCitation}
    >
      Copy citation
    </Button>
  </Callout>
  <p class="small muted">
    Suggested citation for this preview. The permanent address, authorship and any DOI are pending
    CPN editorial confirmation.
  </p>
</Card>
