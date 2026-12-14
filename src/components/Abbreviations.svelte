<script lang="ts">
  import { untrack, flushSync } from 'svelte';
  import { getApp } from '../lib/context';
  import { count } from '../lib/format';
  import {
    GLOSSARY,
    GLOSSARY_SIZE,
    filterGlossary,
    listSeparator,
    type GlossaryTerm,
  } from '../lib/glossary';
  import { codesForAbbreviation, type ExploreLink, type MoaRow } from '../lib/guide';
  import ExploreTag from './ExploreTag.svelte';
  import Button from './ui/Button.svelte';

  // Brought forward from the master-era UI (legacy #seed-abbreviations), as a Treatment
  // guide section with a filter box. Terms naming a FRAC group (DMI, MBC, QoI, SDHI) and
  // RUP link to their products in Explore.
  let { frac, rupCount }: { frac: readonly MoaRow[]; rupCount: number } = $props();

  const app = getApp();
  let query = $state('');
  const groups = $derived(filterGlossary(GLOSSARY, query));
  const shown = $derived(groups.reduce((n, g) => n + g.terms.length, 0));
  const countText = $derived(
    query.trim() ? `${shown} of ${count(GLOSSARY_SIZE, 'term')}` : count(GLOSSARY_SIZE, 'term'),
  );

  // Printing shows every term: the filter is cleared while printing, then restored.
  $effect(() => {
    let saved = '';
    const before = () => {
      saved = query;
      if (saved) {
        query = '';
        flushSync();
      }
    };
    const after = () => {
      if (saved) query = saved;
      saved = '';
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  });

  $effect(() => {
    if (!query.trim()) return;
    const message = shown
      ? `${countText} shown.`
      : 'No terms match. Try a shorter search or clear the filter.';
    untrack(() => app.announcer.announce(message));
  });

  function links(t: GlossaryTerm): ExploreLink[] {
    if (t.term === 'RUP')
      return [{ label: 'Restricted-use flag: Yes', patch: { rup: ['yes'] }, count: rupCount }];
    return codesForAbbreviation(frac, t.term).map((code) => ({
      label: `FRAC ${code}`,
      patch: { frac: [code] },
      count: frac.find((r) => r.code === code)?.count ?? 0,
    }));
  }
</script>

<section
  class="panel doc-section abbreviations"
  id="guide-terms"
  aria-labelledby="guide-terms-title"
>
  <h3 id="guide-terms-title">Abbreviations &amp; terms</h3>
  <p>
    Full names and plain-language explanations for abbreviations used in product information,
    treatment guidance, and source references.
  </p>
  <div class="term-search">
    <label for="term-search">Filter abbreviations and terms</label>
    <div class="term-search-row">
      <input
        id="term-search"
        type="search"
        placeholder="e.g. RUP, label, fungicide"
        autocomplete="off"
        aria-describedby="term-count"
        bind:value={query}
      />
      <span id="term-count" class="term-count">{countText}</span>
    </div>
  </div>
  {#each groups as g (g.id)}
    <h4 id={g.id}>{g.title}</h4>
    <dl class="abbreviation-list">
      {#each g.terms as t (t.term)}
        {@const ls = links(t)}
        <div>
          <dt>{t.term}</dt>
          <dd>
            <strong>{t.name}</strong>
            {t.text}
            {#if ls.length}<span class="term-links">
                {#each ls as l (l.label)}<ExploreTag
                    label={l.label}
                    patch={l.patch}
                    count={l.count}
                    tone={t.term === 'RUP' ? 'caution' : 'neutral'}
                  />{/each}
              </span>{/if}
          </dd>
        </div>
      {/each}
    </dl>
    {#if g.note || g.references.length}
      <p class="small">
        {#if g.note}{`${g.note} `}{/if}{#if g.references.length}{g.references.length > 1
            ? 'References'
            : 'Reference'}: {#each g.references as r, i (r.url)}{listSeparator(
              i,
              g.references.length,
            )}<a href={r.url} target="_blank" rel="noopener noreferrer">{r.text}</a>{/each}.{/if}
      </p>
    {/if}
  {:else}
    <p class="empty-terms">
      No terms match “{query.trim()}”.
      <Button variant="quiet" size="sm" onclick={() => (query = '')}>Clear filter</Button>
    </p>
  {/each}
</section>

<style>
  /* Term list: the abbreviation in the brand green, its meaning beside it. */
  .abbreviations h4 {
    margin: 22px 0 4px;
    font:
      700 1.125rem/1.3 var(--font-heading),
      sans-serif;
    color: var(--color-brand-700);
  }
  .term-search {
    max-width: 34rem;
    margin: 14px 0 4px;
  }
  .term-search label {
    display: block;
    margin-bottom: 4px;
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .term-search-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .term-search input {
    flex: 1 1 auto;
    min-width: 0;
    padding: 9px 12px;
    border: 1px solid var(--color-line-strong);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
    color: var(--color-ink);
    font-size: 0.9375rem;
  }
  .term-count {
    flex: none;
    color: var(--color-ink-muted);
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
  }
  .abbreviations .abbreviation-list {
    display: block;
    margin: 6px 0 14px;
    font-size: 0.875rem;
  }
  .abbreviation-list > div {
    display: grid;
    grid-template-columns: minmax(74px, 120px) minmax(0, 1fr);
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid var(--color-line);
  }
  .abbreviations .abbreviation-list dt {
    font-weight: 700;
    color: var(--color-brand-700);
    overflow-wrap: anywhere;
  }
  .abbreviations .abbreviation-list dd {
    margin: 0;
    font-weight: 400;
    color: var(--color-ink);
    overflow-wrap: anywhere;
  }
  .term-links {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-left: 6px;
    vertical-align: middle;
  }
  .empty-terms {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  @media (max-width: 420px) {
    .abbreviation-list > div {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }
    .term-search-row {
      flex-wrap: wrap;
    }
  }
  @media print {
    .term-search {
      display: none;
    }
  }
</style>
