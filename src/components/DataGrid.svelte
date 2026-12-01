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
  import { SIGNAL_VALUES } from '../lib/filters';
  import { count, fmt, numberWord } from '../lib/format';
  import { MAX_COMPARE } from '../lib/compare';
  import { exploreCount, technologyLinks } from '../lib/guide';
  import ExploreTag from './ExploreTag.svelte';
  import ExtLink from './ExtLink.svelte';
  import Icon from './Icon.svelte';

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
  const label = (key: string) =>
    key === 'NONE' ? 'None reported by EPA' : key === 'NOT_SUPPLIED' ? 'Not supplied' : key;
  const signalKeys = $derived(
    SIGNAL_VALUES.filter((key) => a.signal_word_counts?.[key] !== undefined),
  );
  const tone = (key: string) => (key === 'DANGER' ? 'danger' : key === 'WARNING' ? 'warning' : '');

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

<section
  class="panel doc-section summary"
  id="sources-summary"
  aria-labelledby="sources-summary-title"
>
  <h3 id="sources-summary-title">At a glance</h3>
  {#if warning}
    <p class="notice"><strong>{warning.title}</strong> {warning.message}</p>
  {/if}
  {#if ready}
    <dl class="tiles">
      {#each summary as tile (tile.label)}
        <div>
          <dt>{tile.label}</dt>
          <dd>
            <span class="tile-value">{tile.value}</span>
            <span class="tile-note">{tile.note}</span>
          </dd>
        </div>
      {/each}
    </dl>
  {/if}
  <p class="quick-links">
    <a href="#sources-currency">Update history</a>
    <a href="#sources-sites">Products by site</a>
    <a href="#sources-cite">How to cite</a>
    <ExtLink
      url={app.status?.scheduler?.workflow_url || UPDATE_WORKFLOW_URL}
      text="View source update runs"
    />
  </p>
</section>

<!--
  Brought forward from the later (master-era) UI: About, dates and citation. The Oct 19
  reference has no About section; these panels sit in Sources & updates. The usage steps
  are reworded for the Oct 19 tabs and controls.
-->
<section class="panel doc-section" id="sources-about" aria-labelledby="sources-about-title">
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
    Known deltamethrin products and grain-storage-only entries are excluded. Crop groups are not
    expanded into unverified uses. Missing ingredient information is flagged for review. Federal
    registration does not establish state approval.
  </p>
  <h4>How to use it</h4>
  <ol class="steps">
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
</section>

<!--
  Intentional deviation (PLAN.md Phase 3): legacy's "Automatic source checks" panel
  showed the last EPA check and a 48-hour staleness warning. Checks no longer commit,
  so this panel shows the EPA data date, when the catalog last changed, and the
  update history instead.
-->
<section class="panel doc-section" id="sources-currency" aria-labelledby="sources-currency-title">
  <h3 id="sources-currency-title">Data currency &amp; update history</h3>
  <p>
    An automated job checks EPA’s published Excel export weekly, on Mondays at <strong>
      6:30 a.m. America/Chicago
    </strong>, and publishes a new catalog only when the data have changed. A schedule being
    configured does not establish that a run has succeeded.
  </p>
  <dl class="facts">
    <dt>EPA data as of</dt>
    <dd>{fmt(epaDataAsOf(app.catalog))} (EPA workbook created)</dd>
    <dt>Catalog last changed</dt>
    <dd>{fmt(catalogLastChanged(app.catalog, app.status))}</dd>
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
    <table class="data-table history">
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
              class="counts"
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
</section>

<section class="panel doc-section" id="sources-coverage" aria-labelledby="sources-coverage-title">
  <h3 id="sources-coverage-title">Coverage of the supplied EPA export</h3>
  <div class="metrics">
    <div>
      <strong>{app.catalog.products.length.toLocaleString()}</strong><small>
        Active registrations included
      </small>
    </div>
    <div>
      <strong>{a.row_count?.toLocaleString() || '—'}</strong><small>Source rows checked</small>
    </div>
    <div>
      <strong>{a.excluded_records?.length ?? '—'}</strong><small>
        Deltamethrin / cutoff exclusions
      </small>
    </div>
    <div>
      <strong>{a.distinct_ingredients ?? '—'}</strong><small>Distinct EPA ingredient codes</small>
    </div>
  </div>
  <p>{m.coverage_note || 'No EPA catalog is connected.'}</p>
  <p>{a.currency_note || ''}</p>
</section>

<section class="panel doc-section" id="sources-sites" aria-labelledby="sources-sites-title">
  <h3 id="sources-sites-title">Products by requested site</h3>
  <p>A registration can appear under several sites. Counts overlap and should not be added.</p>
  {#if ready}<p class="small muted">Select a site to see its products in Explore.</p>{/if}
  <table class="data-table sites">
    <caption class="sr-only">Included registrations by EPA site</caption>
    <thead>
      <tr><th scope="col">EPA site</th><th scope="col" class="num">Included registrations</th></tr>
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
          <td class="num">{a.counts_by_site?.[site]?.toLocaleString() ?? '—'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>

<section class="panel doc-section" id="sources-signals" aria-labelledby="sources-signals-title">
  <h3 id="sources-signals-title">Signal words &amp; classification coverage</h3>
  {#if ready && signalKeys.length}
    <p class="tag-row">
      {#each signalKeys as key (key)}<ExploreTag
          label={label(key)}
          patch={{ signal: [key] }}
          count={exploreCount(app.catalog, { signal: [key] })}
          class="safety-badge {tone(key)}"
        />{/each}<ExploreTag
        label="Restricted-use flag: Yes"
        patch={{ rup: ['yes'] }}
        count={exploreCount(app.catalog, { rup: ['yes'] })}
        class="safety-badge warning"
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
  <p class="link-row">
    <button data-tab="guide" onclick={() => app.goTo('guide', true)}>
      <Icon name="book" />Open treatment guide
    </button>
    <a href="#guide-signals">Signal words in the treatment guide</a>
  </p>
</section>

<section
  class="panel doc-section"
  id="sources-connections"
  aria-labelledby="sources-connections-title"
>
  <h3 id="sources-connections-title">Source dates &amp; connections</h3>
  <dl class="facts">
    <dt>EPA source</dt>
    <dd>{m.source_acquisition || 'Not connected'}</dd>
    <dt>Workbook created</dt>
    <dd>{fmt(m.source_snapshot_date)}</dd>
    <dt>Imported</dt>
    <dd>{fmt(importedAt(app.catalog))}</dd>
    <dt>Catalog last changed</dt>
    <dd>{fmt(catalogLastChanged(app.catalog, app.status))}</dd>
    <dt>Greenbook</dt>
    <dd>
      {m.greenbook?.state || 'Not connected'} · {count(
        m.greenbook?.matched || 0,
        'match',
        'matches',
      )}
    </dd>
    <dt>CDMS / TELUS</dt>
    <dd>{m.cdms?.state || 'Not connected'} · {count(m.cdms?.matched || 0, 'match', 'matches')}</dd>
    <dt>Automatic updates</dt>
    <dd>{automaticUpdatesText(app.catalog, app.standalone, app.flags.usingEmbeddedSnapshot)}</dd>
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
</section>

<section class="panel doc-section" id="sources-scope" aria-labelledby="sources-scope-title">
  <h3 id="sources-scope-title">Scope &amp; ingredient quality</h3>
  <dl class="facts">
    <dt>Status group</dt>
    <dd>Active Products (export: Active)</dd>
    <dt>Status-date start</dt>
    <dd>Blank / no lower limit</dd>
    <dt>Status-date end</dt>
    <dd>{fmt(m.status_date_end)}</dd>
    <dt>Base-product formulations</dt>
    <dd>{count(a.base_linked_formulations ?? 0, 'distributor record')}</dd>
    <dt>Missing formulations</dt>
    <dd>{a.missing_formulation_products ?? 0}</dd>
    <dt>Missing percentage</dt>
    <dd>{count(a.missing_percent_products ?? 0, 'record')}</dd>
  </dl>
  <p>
    All {count(app.catalog.scope.sites.length, 'site name')} are matched exactly, ignoring capitalization
    and extra spaces. Crop groups are not expanded. Known deltamethrin records are excluded; records with
    missing ingredients are clearly flagged for review.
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
</section>

<section class="panel doc-section" id="sources-updates" aria-labelledby="sources-updates-title">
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
</section>

<section class="panel doc-section" id="sources-products" aria-labelledby="sources-products-title">
  <h3 id="sources-products-title">Products &amp; technologies</h3>
  <p>
    The list includes every matching registration in the export, including distributor products and
    other technologies indexed under the requested sites. It is not limited by brand name or a
    hand-selected product list.
  </p>
  {#if technologies.length}
    <p class="tag-row">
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
</section>

<section class="panel doc-section" id="sources-cite" aria-labelledby="sources-cite-title">
  <h3 id="sources-cite-title">How to cite this tool</h3>
  <div class="citation">
    <p id="tool-citation" bind:this={citationEl}>{citationText(app.catalog)}</p>
    <button type="button" class="copy" id="copy-citation" onclick={copyCitation}>
      Copy citation
    </button>
  </div>
  <p class="small muted">
    Suggested citation for this preview. The permanent address, authorship and any DOI are pending
    CPN editorial confirmation.
  </p>
</section>

<style>
  .doc-section {
    min-width: 0;
  }
  .doc-section > p {
    max-width: 80ch;
  }
  .doc-section h4 {
    margin: 18px 0 6px;
    font:
      700 1.125rem/1.3 var(--font-heading),
      sans-serif;
    color: var(--green-dark);
  }
  .doc-section .steps li {
    color: var(--ink);
  }

  /* At a glance: four tiles, then quick links. */
  .doc-section .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
    gap: 12px;
    margin: 0 0 14px;
  }
  .tiles > div {
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-left: 3px solid var(--green);
    border-radius: 6px;
    background: #fafbf7;
  }
  .doc-section .tiles dt {
    font-size: 0.6875rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .doc-section .tiles dd {
    margin: 2px 0 0;
    font-weight: 400;
  }
  .tile-value {
    display: block;
    color: var(--green-dark);
    font:
      700 1.375rem/1.25 var(--font-heading),
      sans-serif;
  }
  .tile-note {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: 0.75rem;
    line-height: 1.45;
  }
  .quick-links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    margin: 0;
    font-size: 0.875rem;
  }
  .summary .notice {
    margin: 0 0 14px;
  }

  /* Label / value pairs: label column, then the value. */
  .doc-section .facts {
    grid-template-columns: minmax(9rem, max-content) minmax(0, 1fr);
    gap: 6px 20px;
    margin: 0 0 14px;
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
  }
  .data-table th,
  .data-table td {
    padding: 8px 12px;
  }
  .data-table thead th {
    font-size: 0.75rem;
    color: var(--muted);
    font-weight: 700;
  }
  .data-table tbody th {
    font-weight: 600;
  }
  .data-table .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .history .counts {
    white-space: nowrap;
  }
  .sites {
    max-width: 40rem;
  }

  .tag-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .link-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 18px;
  }
  .link-row button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  /* Citation: the text in a quote-like box with its copy button. */
  .citation {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 12px;
    padding: 14px 16px;
    border: 1px solid var(--line);
    border-left: 3px solid var(--green);
    border-radius: 6px;
    background: #fafbf7;
  }
  .doc-section .citation p {
    flex: 1 1 22rem;
    margin: 0;
    color: var(--ink);
    font-size: 0.875rem;
    overflow-wrap: anywhere;
  }
  .citation .copy {
    flex: none;
  }
  @media screen and (max-width: 700px) {
    .citation .copy {
      width: 100%;
    }
    .doc-section .facts {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
    .doc-section .facts dd {
      margin-bottom: 8px;
    }
  }
  @media print {
    .quick-links,
    .citation .copy,
    .link-row {
      display: none !important;
    }
  }
</style>
