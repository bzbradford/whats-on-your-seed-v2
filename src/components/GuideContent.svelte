<script lang="ts">
  import { getApp } from '../lib/context';
  import { fmt } from '../lib/format';
  import { exploreCount, moaRows, signalLink, treatmentLinks } from '../lib/guide';
  import { purposeIcon } from '../lib/product-facts';
  import Abbreviations from './Abbreviations.svelte';
  import ExploreTag from './ExploreTag.svelte';
  import ExtLink from './ExtLink.svelte';
  import Icon from './Icon.svelte';
  import SourceLinks from './SourceLinks.svelte';

  // Oct 19 renderGuide(), as linkable sections (ids in GUIDE_SECTIONS): the text is the
  // catalog's reviewed education content, unchanged; FRAC/IRAC groups, signal words and
  // treatment types link into Explore products with their product counts.
  const app = getApp();
  const e = $derived(app.catalog.education!);
  const frac = $derived(moaRows(app.catalog, 'frac'));
  const irac = $derived(moaRows(app.catalog, 'irac'));
  const tables = $derived([
    { scheme: 'FRAC', title: 'Fungicide groups (FRAC)', rows: frac },
    { scheme: 'IRAC', title: 'Insecticide groups (IRAC)', rows: irac },
  ]);
  const rupCount = $derived(exploreCount(app.catalog, { rup: ['yes'] }));
  const signalTone = (word: string) =>
    word === 'DANGER' ? 'danger' : word === 'WARNING' ? 'warning' : '';
</script>

<section class="panel doc-section" id="guide-types" aria-labelledby="guide-types-title">
  <h3 id="guide-types-title">Treatment types at a glance</h3>
  <p class="lede">
    {e.status} · Reviewed {fmt(e.reviewed_on)}. Match the product to a diagnosed or anticipated
    pest; this is not an efficacy ranking.
  </p>
  <ul class="type-grid">
    {#each e.treatments as t (t.type)}
      {@const links = treatmentLinks(app.catalog, t.type)}
      <li class="type-card">
        <h4><Icon name={purposeIcon(t.type.split(' ')[0])} />{t.type}</h4>
        <dl>
          <div>
            <dt>Purpose</dt>
            <dd>{t.purpose}</dd>
          </div>
          <div>
            <dt>What to compare</dt>
            <dd>{t.compare}</dd>
          </div>
          <div>
            <dt>Limits / considerations</dt>
            <dd>{t.limit}</dd>
          </div>
        </dl>
        <p class="card-foot">
          <span class="small">Sources: <SourceLinks ids={t.source_ids} sources={e.sources} /></span>
          {#if links.length}<span class="explore-links">
              {#each links as l (l.label)}<ExploreTag
                  label={l.label}
                  patch={l.patch}
                  count={l.count}
                  class="purpose-badge"
                >
                  <Icon name={purposeIcon(l.label)} />{l.label}
                </ExploreTag>{/each}
            </span>{/if}
        </p>
      </li>
    {/each}
  </ul>
  <p class="note">{e.technology_note}</p>
</section>

<section class="panel doc-section" id="guide-frac" aria-labelledby="guide-frac-title">
  <h3 id="guide-frac-title">FRAC &amp; IRAC groups</h3>
  <p>{e.classification_note}</p>
  <p>{e.resistance_note}</p>
  <p class="small">Sources: <SourceLinks ids={['FRAC', 'IRAC']} sources={e.sources} /></p>
  <p class="small muted">
    The groups of this catalog’s reviewed ingredients. Select a group to see its products in
    Explore.
  </p>
  <div class="moa-tables">
    {#each tables as table (table.scheme)}
      <div class="moa-table">
        <h4 id="guide-{table.scheme.toLowerCase()}-groups">{table.title}</h4>
        <table class="doc-table compact">
          <caption class="sr-only">
            {table.title} in this catalog, with their product counts
          </caption>
          <thead>
            <tr><th scope="col">Group · products</th><th scope="col">Group and target</th></tr>
          </thead>
          <tbody>
            {#each table.rows as row (row.code)}
              <tr>
                <th scope="row">
                  <ExploreTag
                    label="{table.scheme} {row.code}"
                    patch={table.scheme === 'FRAC' ? { frac: [row.code] } : { irac: [row.code] }}
                    count={row.count}
                  />
                </th>
                <td>{row.classification}</td>
              </tr>
            {:else}
              <tr><td colspan="2">No reviewed groups in this catalog.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/each}
  </div>
  <button data-tab="ingredients" onclick={() => app.goTo('ingredients', true)}>
    <Icon name="flask" />Explore ingredient groups →
  </button>
</section>

<section class="panel doc-section" id="guide-signals" aria-labelledby="guide-signals-title">
  <h3 id="guide-signals-title">EPA signal words</h3>
  <h4>How to read product warnings</h4>
  <p>{e.signal_note}</p>
  <table class="doc-table stack">
    <caption class="sr-only">
      EPA signal words, their meaning, and the products showing each
    </caption>
    <thead>
      <tr>
        <th scope="col">Displayed value · products</th><th scope="col">Meaning</th><th scope="col">
          How to use it
        </th>
      </tr>
    </thead>
    <tbody>
      {#each e.signals as t (t.word)}
        {@const l = signalLink(app.catalog, t.word)}
        <tr>
          <th scope="row">
            {#if l}<ExploreTag
                label={t.word}
                patch={l.patch}
                count={l.count}
                class="safety-badge {signalTone(t.word)}"
              />{:else}{t.word}{/if}
          </th>
          <td data-label="Meaning">{t.meaning}</td>
          <td data-label="How to use it">{t.note}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p>{e.data_note}</p>
  <p class="explore-line">
    <span class="small muted">Restricted-use flag in the EPA export:</span>
    <ExploreTag
      label="Restricted-use flag: Yes"
      patch={{ rup: ['yes'] }}
      count={rupCount}
      class="safety-badge warning"
    />
  </p>
  <p class="small">
    Sources: <SourceLinks ids={['EPA-SIGNAL', 'EPA-LABEL']} sources={e.sources} />
  </p>
</section>

<section class="panel doc-section" id="guide-bmps" aria-labelledby="guide-bmps-title">
  <h3 id="guide-bmps-title">Best management practices</h3>
  <ol class="bmp-list">
    {#each e.bmps as t (t.title)}
      <li>
        <strong>{t.title}.</strong>
        {t.text}
        <span class="small bmp-sources">
          <SourceLinks ids={t.source_ids} sources={e.sources} />
        </span>
      </li>
    {/each}
  </ol>
  <p class="note">
    Practices are general. Follow the applicable U.S. label and local requirements; the Canadian
    resource is used for general stewardship, not Canadian legal requirements.
  </p>
</section>

<Abbreviations {frac} {rupCount} />

<section class="panel doc-section" id="guide-references" aria-labelledby="guide-references-title">
  <h3 id="guide-references-title">References &amp; review dates</h3>
  <p>
    Classification references: FRAC 2026 and IRAC v11.5 (February 2026). The guide is editorially
    reviewed; EPA imports do not automatically reassign resistance groups or rewrite BMPs.
  </p>
  <ul class="references">
    {#each e.sources as x (x.id)}
      <li><span class="source-id">{x.id}</span><ExtLink url={x.url} text={x.title} /></li>
    {/each}
  </ul>
</section>

<style>
  .doc-section {
    min-width: 0;
  }
  .doc-section h4 {
    margin: 18px 0 6px;
    font:
      700 1.125rem/1.3 var(--font-heading),
      sans-serif;
    color: var(--green-dark);
  }
  .doc-section > h3 + h4 {
    margin-top: 0;
  }
  .doc-section > p {
    max-width: 80ch;
  }
  .lede {
    margin-top: 0;
  }
  .note {
    margin-bottom: 0;
  }

  /* Treatment types: one card each. */
  .type-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
    gap: 14px;
    margin: 16px 0;
    padding: 0;
    list-style: none;
  }
  .type-card {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 16px 18px 14px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #fafbf7;
  }
  .type-card h4 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 10px;
    color: var(--green);
  }
  .type-card h4 :global(.icon) {
    width: 20px;
    height: 20px;
    flex: none;
  }
  .doc-section .type-card dl {
    display: block;
    margin: 0 0 12px;
  }
  .type-card dl > div + div {
    margin-top: 8px;
  }
  .doc-section .type-card dt {
    margin: 0;
    font-size: 0.6875rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .doc-section .type-card dd {
    margin: 2px 0 0;
    font-weight: 400;
    color: var(--ink);
    font-size: 0.875rem;
    line-height: 1.5;
  }
  .card-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    margin: auto 0 0;
    padding-top: 10px;
    border-top: 1px solid #edf0e9;
  }
  .explore-links {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  /* FRAC / IRAC groups: two compact tables side by side on wide screens. */
  .moa-tables {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: 8px 24px;
    margin-bottom: 16px;
  }
  .moa-table h4 {
    margin-top: 6px;
  }
  .doc-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
  }
  .doc-table th,
  .doc-table td {
    padding: 8px 10px;
  }
  .doc-table thead th {
    font-size: 0.75rem;
    color: var(--muted);
    font-weight: 700;
  }
  .doc-table tbody th {
    font-weight: 600;
    white-space: nowrap;
  }
  .doc-table.compact td {
    color: var(--ink);
  }
  .doc-table td {
    color: var(--ink);
  }

  /* Signal-word table: rows stack as cards on phones (no sideways scrolling). */
  @media screen and (max-width: 700px) {
    .doc-table.stack thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .doc-table.stack,
    .doc-table.stack tbody,
    .doc-table.stack tr,
    .doc-table.stack th,
    .doc-table.stack td {
      display: block;
    }
    .doc-table.stack tr {
      padding: 10px 0;
      border-bottom: 1px solid var(--line);
    }
    .doc-table.stack th,
    .doc-table.stack td {
      padding: 2px 0;
      border: 0;
      white-space: normal;
    }
    .doc-table.stack td::before {
      content: attr(data-label) ': ';
      font-weight: 700;
      color: var(--muted);
    }
  }

  .explore-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  /* Best management practices: numbered cards. */
  .bmp-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
    gap: 12px;
    margin: 4px 0 16px;
    padding: 0;
    list-style: none;
    counter-reset: bmp;
  }
  .doc-section .bmp-list li {
    position: relative;
    margin: 0;
    padding: 14px 16px 12px 52px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #fafbf7;
    color: var(--ink);
    font-size: 0.875rem;
    counter-increment: bmp;
  }
  .bmp-list li::before {
    content: counter(bmp);
    position: absolute;
    left: 14px;
    top: 13px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--green);
    color: white;
    font:
      700 0.875rem/1 var(--font-heading),
      sans-serif;
  }
  .bmp-list strong {
    display: block;
    margin-bottom: 2px;
    color: var(--green-dark);
    font:
      700 1rem/1.3 var(--font-heading),
      sans-serif;
  }
  .bmp-sources {
    display: block;
    margin-top: 6px;
  }

  /* References: each source's short id (as cited in the sections) beside its title. */
  .references {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .doc-section .references li {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr);
    gap: 10px;
    margin: 0;
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  .source-id {
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--green-dark);
    letter-spacing: 0.02em;
  }
  @media (max-width: 420px) {
    .doc-section .references li {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
  }
  @media print {
    .type-card,
    .bmp-list li {
      break-inside: avoid;
    }
    .doc-section > button {
      display: none;
    }
  }
</style>
