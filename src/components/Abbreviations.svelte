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
  import Card from './ui/Card.svelte';
  import { factList } from './ui/variants';

  // Brought forward from the master-era UI (legacy #seed-abbreviations), as a Treatment
  // guide section with a filter box. Terms naming a FRAC group (DMI, MBC, QoI, SDHI) and
  // RUP link to their products in Explore.
  let { frac, rupCount }: { frac: readonly MoaRow[]; rupCount: number } = $props();

  const app = getApp();
  // Each term in the brand green, its meaning beside it (below it on phones), rows ruled.
  const facts = factList();
  const rowClass = 'border-b border-line py-2.5';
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

<Card as="section" class="doc-section" id="guide-terms" aria-labelledby="guide-terms-title">
  <h3 id="guide-terms-title">Abbreviations &amp; terms</h3>
  <p>
    Full names and plain-language explanations for abbreviations used in product information,
    treatment guidance, and source references.
  </p>
  <div class="mt-3.5 mb-1 max-w-136 print:hidden">
    <label class="mb-1 block text-sm font-semibold" for="term-search">
      Filter abbreviations and terms
    </label>
    <div class="flex items-center gap-3 small:flex-wrap">
      <input
        class="min-w-0 flex-auto rounded-md border border-control-strong bg-surface-raised px-3 py-2 text-base text-ink"
        id="term-search"
        type="search"
        placeholder="e.g. RUP, label, fungicide"
        autocomplete="off"
        aria-describedby="term-count"
        bind:value={query}
      />
      <span id="term-count" class="flex-none text-sm text-ink-muted tabular-nums">{countText}</span>
    </div>
  </div>
  {#each groups as g (g.id)}
    <h4 id={g.id}>{g.title}</h4>
    <dl class={facts.root({ class: 'mt-1.5 mb-3.5 gap-x-0 gap-y-0' })}>
      {#each g.terms as t (t.term)}
        {@const ls = links(t)}
        <dt
          class={facts.term({
            class: [
              rowClass,
              'pr-5 font-bold wrap-anywhere text-brand-700 phone:border-0 phone:pb-0',
            ],
          })}
        >
          {t.term}
        </dt>
        <dd class={facts.value({ class: [rowClass, 'text-ink phone:mb-0 phone:pt-0.5'] })}>
          <strong>{t.name}</strong>
          {t.text}
          {#if ls.length}<span class="ml-1.5 inline-flex flex-wrap gap-1.5 align-middle">
              {#each ls as l (l.label)}<ExploreTag
                  label={l.label}
                  patch={l.patch}
                  count={l.count}
                  tone={t.term === 'RUP' ? 'caution' : 'neutral'}
                />{/each}
            </span>{/if}
        </dd>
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
    <p class="flex flex-wrap items-center gap-x-3 gap-y-2">
      No terms match “{query.trim()}”.
      <Button variant="quiet" size="sm" onclick={() => (query = '')}>Clear filter</Button>
    </p>
  {/each}
</Card>
