<script lang="ts">
  import { getApp } from '../lib/context';
  import { fmt } from '../lib/format';
  import { exploreCount, moaRows, signalLink, signalWordKey, treatmentLinks } from '../lib/guide';
  import { purposeIcon, signalTone } from '../lib/product-facts';
  import Abbreviations from './Abbreviations.svelte';
  import ExploreTag from './ExploreTag.svelte';
  import ExtLink from './ExtLink.svelte';
  import Icon from './Icon.svelte';
  import SourceLinks from './SourceLinks.svelte';
  import Button from './ui/Button.svelte';
  import Card from './ui/Card.svelte';
  import { eyebrow, factList, signalBadgeTone } from './ui/variants';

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

  // A soft box inside a section: the treatment type cards and the numbered practices.
  const inset = 'rounded-md border border-line bg-surface-soft print:break-inside-avoid';
  const facts = factList({ layout: 'stacked' });
</script>

<Card as="section" class="doc-section" id="guide-types" aria-labelledby="guide-types-title">
  <h3 id="guide-types-title">Treatment types at a glance</h3>
  <p class="mt-0">
    {e.status} · Reviewed {fmt(e.reviewed_on)}. Match the product to a diagnosed or anticipated
    pest; this is not an efficacy ranking.
  </p>
  <ul
    class="my-4 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3.5 p-0"
  >
    {#each e.treatments as t (t.type)}
      {@const links = treatmentLinks(app.catalog, t.type)}
      <li class={[inset, 'm-0 flex flex-col px-4.5 pt-4 pb-3.5']}>
        <h4 class="mt-0 mb-2.5 flex items-center gap-2 text-brand-600 [&_.icon]:shrink-0">
          <Icon name={purposeIcon(t.type.split(' ')[0])} />{t.type}
        </h4>
        <dl class={facts.root({ class: 'mb-3 text-ink' })}>
          <dt class={facts.term({ class: eyebrow() })}>Purpose</dt>
          <dd class={facts.value()}>{t.purpose}</dd>
          <dt class={facts.term({ class: eyebrow() })}>What to compare</dt>
          <dd class={facts.value()}>{t.compare}</dd>
          <dt class={facts.term({ class: eyebrow() })}>Limits / considerations</dt>
          <dd class={facts.value()}>{t.limit}</dd>
        </dl>
        <p
          class="mt-auto mb-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line-subtle pt-2.5"
        >
          <span class="small">Sources: <SourceLinks ids={t.source_ids} sources={e.sources} /></span>
          {#if links.length}<span class="inline-flex flex-wrap gap-1.5">
              {#each links as l (l.label)}<ExploreTag
                  label={l.label}
                  patch={l.patch}
                  count={l.count}
                >
                  <Icon name={purposeIcon(l.label)} />{l.label}
                </ExploreTag>{/each}
            </span>{/if}
        </p>
      </li>
    {/each}
  </ul>
  <p class="mb-0">{e.technology_note}</p>
</Card>

<Card as="section" class="doc-section" id="guide-frac" aria-labelledby="guide-frac-title">
  <h3 id="guide-frac-title">FRAC &amp; IRAC groups</h3>
  <p>{e.classification_note}</p>
  <p>{e.resistance_note}</p>
  <p class="small">Sources: <SourceLinks ids={['FRAC', 'IRAC']} sources={e.sources} /></p>
  <p class="small muted">
    The groups of this catalog’s reviewed ingredients. Select a group to see its products in
    Explore.
  </p>
  <div class="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-x-6 gap-y-2">
    {#each tables as table (table.scheme)}
      <div>
        <h4 class="mt-1.5" id="guide-{table.scheme.toLowerCase()}-groups">{table.title}</h4>
        <table class="doc-table">
          <caption class="sr-only">
            {table.title} in this catalog, with their product counts
          </caption>
          <thead>
            <tr><th scope="col">Group · products</th><th scope="col">Group and target</th></tr>
          </thead>
          <tbody>
            {#each table.rows as row (row.code)}
              <tr>
                <th scope="row" class="whitespace-nowrap">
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
  <Button class="print:hidden" data-tab="ingredients" onclick={() => app.goTo('ingredients', true)}>
    <Icon name="flask" />Explore ingredient groups →
  </Button>
</Card>

<Card as="section" class="doc-section" id="guide-signals" aria-labelledby="guide-signals-title">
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
          <th scope="row" class="whitespace-nowrap phone:whitespace-normal">
            {#if l}<ExploreTag
                label={t.word}
                patch={l.patch}
                count={l.count}
                tone={signalBadgeTone(signalTone(signalWordKey(t.word)))}
              />{:else}{t.word}{/if}
          </th>
          <td data-label="Meaning">{t.meaning}</td>
          <td data-label="How to use it">{t.note}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p>{e.data_note}</p>
  <p class="flex flex-wrap items-center gap-2">
    <span class="small muted">Restricted-use flag in the EPA export:</span>
    <ExploreTag
      label="Restricted-use flag: Yes"
      patch={{ rup: ['yes'] }}
      count={rupCount}
      tone="caution"
    />
  </p>
  <p class="small">
    Sources: <SourceLinks ids={['EPA-SIGNAL', 'EPA-LABEL']} sources={e.sources} />
  </p>
</Card>

<Card as="section" class="doc-section" id="guide-bmps" aria-labelledby="guide-bmps-title">
  <h3 id="guide-bmps-title">Best management practices</h3>
  <ol
    class="bmp-list mt-1 mb-4 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3 p-0"
  >
    {#each e.bmps as t (t.title)}
      <li class={[inset, 'relative m-0 pt-3.5 pr-4 pb-3 pl-13 text-ink']}>
        <strong class="mb-0.5 block font-heading text-base/[1.3] font-bold text-brand-700">
          {t.title}.
        </strong>
        {t.text}
        <span class="small mt-1.5 block">
          <SourceLinks ids={t.source_ids} sources={e.sources} />
        </span>
      </li>
    {/each}
  </ol>
  <p class="mb-0">
    Practices are general. Follow the applicable U.S. label and local requirements; the Canadian
    resource is used for general stewardship, not Canadian legal requirements.
  </p>
</Card>

<Abbreviations {frac} {rupCount} />

<Card
  as="section"
  class="doc-section"
  id="guide-references"
  aria-labelledby="guide-references-title"
>
  <h3 id="guide-references-title">References &amp; review dates</h3>
  <p>
    Classification references: FRAC 2026 and IRAC v11.5 (February 2026). The guide is editorially
    reviewed; EPA imports do not automatically reassign resistance groups or rewrite BMPs.
  </p>
  <ul class="m-0 list-none p-0">
    {#each e.sources as x (x.id)}
      <li
        class="m-0 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2.5 border-b border-line py-2 max-[420px]:grid-cols-1 max-[420px]:gap-0"
      >
        <span class="text-xs font-bold tracking-wide text-brand-700">{x.id}</span><ExtLink
          url={x.url}
          text={x.title}
        />
      </li>
    {/each}
  </ul>
</Card>

<style>
  /* Sections, headings, paragraphs and tables: styles/doc.css. */

  /* Signal-word table: rows stack as cards on phones (no sideways scrolling). */
  @media screen and (max-width: 700px) {
    .stack thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .stack,
    .stack tbody,
    .stack tr,
    .stack th,
    .stack td {
      display: block;
    }
    .stack tr {
      padding: 10px 0;
      border-bottom: 1px solid var(--color-line);
    }
    .stack th,
    .stack td {
      padding: 2px 0;
      border: 0;
    }
    .stack td::before {
      content: attr(data-label) ': ';
      font-weight: 700;
      color: var(--color-ink-muted);
    }
  }

  /* Best management practices: numbered cards (the number is a counter). */
  .bmp-list {
    counter-reset: bmp;
  }
  .bmp-list > li {
    counter-increment: bmp;
  }
  .bmp-list > li::before {
    content: counter(bmp);
    position: absolute;
    left: 14px;
    top: 13px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: var(--radius-full);
    background: var(--color-brand-600);
    color: white;
    font:
      700 var(--text-sm) / 1 var(--font-heading),
      sans-serif;
  }
</style>
