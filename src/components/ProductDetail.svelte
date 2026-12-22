<script lang="ts">
  import { getApp } from '../lib/context';
  import { fmt } from '../lib/format';
  import { EPA_LABEL_SEARCH, labelAccess, workbookLabelFile } from '../lib/labels';
  import {
    baseRegistration,
    coverageText,
    detailWarning,
    documentTypeText,
    epaSpelling,
    epaTypeText,
    recordTypeText,
    ref,
    rupText,
  } from '../lib/product-facts';
  import type { Product } from '../lib/types';
  import ExtLink from './ExtLink.svelte';
  import Icon from './Icon.svelte';
  import LabelAction from './LabelAction.svelte';
  import SafetyBadges from './SafetyBadges.svelte';
  import Badge from './ui/Badge.svelte';
  import Button from './ui/Button.svelte';
  import Callout from './ui/Callout.svelte';
  import Card from './ui/Card.svelte';
  import { factList, heading, nameLink } from './ui/variants';

  let { p }: { p: Product } = $props();
  const app = getApp();
  const reference = $derived(app.catalog.ingredient_reference);
  const warning = $derived(detailWarning(p));
  const x = $derived(labelAccess(p));
  const workbookLabel = $derived(workbookLabelFile(p));
  const epaName = $derived(epaSpelling(p.name, p.name_raw));
  const epaRegistrant = $derived(epaSpelling(p.registrant, p.registrant_raw));
  /** EPA's own type of a distributor record that took its base registration's type. */
  const epaType = $derived(epaTypeText(p));
  const h3 = heading({ level: 'section', class: 'mt-0 mb-3' });
  const facts = factList({ layout: 'stacked', strong: true });
</script>

{#if warning}<Callout class="mb-5.5">{warning}</Callout>{/if}
<Card
  as="section"
  class="mb-5.5 p-6.25 text-sm/[1.6] text-ink-muted phone:p-5"
  data-testid="label-panel"
>
  <h3 class={h3}>Product label downloads</h3>
  <p><strong>EPA registration {p.registration_number}</strong> · {p.registrant}</p>
  <div class="flex flex-wrap items-center gap-x-5 gap-y-3 *:inline-flex *:min-h-11 *:items-center">
    <LabelAction product={p} class="phone:w-full" />{#if x.pdf}<ExtLink
        url={x.lookup}
        text="Search EPA label history"
      />{/if}{#if x.formerNumber}<span>
        Filed under its former number {x.formerNumber}
      </span>{/if}
  </div>
  {#if x.supplemental.length}
    <p><strong>Newer supplemental labeling</strong> (adds to or changes the label above):</p>
    <ul class="mt-0 mb-3 list-disc pl-5" data-testid="supplemental-labels">
      {#each x.supplemental as s (s.url)}
        <li class="mb-2.25"><ExtLink url={s.url} text={s.description + ' · ' + fmt(s.date)} /></li>
      {/each}
    </ul>
  {/if}
  <p>{x.note}</p>
  <p class="small muted">
    {x.pdf
      ? `Source: the newest EPA file with a full label for this ${x.formerNumber ? 'registration, now transferred' : 'exact registration'}, from the files listed in its workbook row. `
      : ''}An internet connection is needed to open label documents. If a link fails, <ExtLink
      url={EPA_LABEL_SEARCH}
      text="open EPA label search"
    /> and enter the full registration number above.
  </p>
  <p class="small muted">
    EPA files may contain master, supplemental or historical labeling. Check the marketed product’s
    current container label, seed tag, crop uses and state requirements.{x.distributor
      ? ' A base-registration label is not a substitute for the distributor’s marketed label.'
      : ''}
  </p>
</Card>
<Callout as="section" class="mb-5.5" data-testid="safety-panel">
  <h3 class={heading({ level: 'section', class: 'mt-0 mb-2' })}>EPA signal word &amp; warnings</h3>
  <SafetyBadges product={p} />
  <p>
    <strong>EPA restricted-use flag:</strong>
    {rupText(p)}{#if p.safety?.restricted_use_reason}<br /><strong>EPA reason:</strong>
      {p.safety.restricted_use_reason}{/if}
  </p>
  {#if p.safety?.base_restricted_use}
    <p data-testid="base-restricted">
      <strong>
        Its base registration (EPA {baseRegistration(p.id)}) is a restricted-use product.
      </strong>
      EPA doesn’t give distributor records a flag of their own; check the distributor label.
    </p>
  {/if}
  <p>
    These fields come from this registration’s EPA workbook row, created {fmt(
      p.source_snapshot_date,
    )}. Current label precautions have not been reviewed. {p.safety?.signal_word_raw &&
    p.safety?.signal_word_state === 'unrecognized'
      ? 'Unrecognized source value: ' + p.safety.signal_word_raw + '. '
      : ''}Missing fields are not filled from the base product. “None” does not mean harmless.
  </p>
  <p>
    Check the current label and seed tag for PPE, first aid, environmental hazards, treated-seed
    restrictions, storage, and disposal. An SDS signal word may differ from the EPA label signal
    word.
  </p>
  {#if workbookLabel}
    <p>
      <ExtLink
        url={workbookLabel.url}
        text={'EPA-accepted label listed in the workbook · ' + fmt(workbookLabel.date)}
      /><br /><span class="small muted">
        {x.formerNumber
          ? `Filed under this registration’s former number ${x.formerNumber}`
          : 'Exact registration match'}; file contents and current applicability have not been
        reviewed.
      </span>
    </p>
  {/if}
  <Button class="text-base" data-tab="guide" onclick={() => app.goTo('guide', true)}>
    <Icon name="book" />Signal words &amp; BMP guide →
  </Button>
</Callout>
<div class="grid grid-cols-[1.5fr_1fr] gap-6.25 *:min-w-0 phone:grid-cols-1 phone:gap-4.5">
  <div>
    <h3 class={h3}>Ingredient breakdown</h3>
    {#if p.ingredient_source_url}
      <p class="small muted">
        Ingredient evidence: <ExtLink
          url={p.ingredient_source_url}
          text={p.ingredient_source || 'Product label'}
        />
      </p>
    {/if}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="table-scroll"
      role="region"
      aria-label="Ingredient breakdown; scroll to view all columns"
      tabindex="0"
    >
      <table>
        <caption class="sr-only">Ingredient percentages, purposes, and groups</caption>
        <thead>
          <tr>
            <th scope="col">Ingredient</th><th scope="col">In product</th><th scope="col">
              Purpose / group
            </th>
          </tr>
        </thead>
        <tbody>
          {#each p.ingredients as a, i (i)}
            <tr>
              <th scope="row">
                <button
                  class={nameLink({ class: 'min-h-11 font-semibold' })}
                  data-ingredient={a.name}
                  aria-haspopup="dialog"
                  onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
                >
                  {a.name}
                </button>
              </th><td>{a.percent == null ? 'Not supplied' : a.percent + '%'}</td><td>
                {ref(reference, a).purpose}<br /><span class="muted">
                  {ref(reference, a).group}
                </span>
              </td>
            </tr>
          {:else}
            <tr><td colspan="3">Ingredients not supplied by source.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="small muted">
      {coverageText(reference, p)}. Percentages are the EPA-reported values. Check the ingredient
      name and source label for the concentration basis, especially plant-incorporated protectants;
      values are not dose or performance scores.
    </p>
    <h3 class={heading({ level: 'section', class: 'mt-6.25 mb-3' })}>
      Sites within the project scope
    </h3>
    {#each p.sites as site, i (site)}{i ? ' ' : ''}<Badge tone="green">{site}</Badge>{/each}
    <p class="small muted">
      {p.source_sites_note || 'Only exact seed-treatment sites listed in the EPA export are shown.'}
    </p>
  </div>
  <Card class="p-6.25 phone:p-5">
    <h3 class={h3}>Record &amp; provenance</h3>
    <dl class={facts.root()}>
      <dt class={facts.term()}>EPA registration</dt>
      <dd class={facts.value()}>{p.registration_number}</dd>
      <dt class={facts.term()}>Registrant / manufacturer</dt>
      <dd class={facts.value()}>{p.registrant}</dd>
      {#if epaName}<dt class={facts.term()}>EPA lists the name as</dt>
        <dd class={facts.value()} data-testid="epa-spelling">{epaName}</dd>{/if}
      {#if epaRegistrant}<dt class={facts.term()}>EPA lists the registrant as</dt>
        <dd class={facts.value()} data-testid="epa-spelling">{epaRegistrant}</dd>{/if}
      <dt class={facts.term()}>Record type</dt>
      <dd class={facts.value()}>{recordTypeText(p.record_type)}</dd>
      {#if p.pesticide_type}<dt class={facts.term()}>Technology (EPA pesticide type)</dt>
        <dd class={facts.value()}>{p.pesticide_type}</dd>{/if}
      {#if epaType}<dt class={facts.term()}>EPA lists the type as</dt>
        <dd class={facts.value()} data-testid="epa-type">
          {epaType}<br /><span class="small muted">
            The type shown is its base registration’s (EPA {baseRegistration(p.id)}).
          </span>
        </dd>{/if}
      <dt class={facts.term()}>Ingredient basis</dt>
      <dd class={facts.value()}>
        {p.ingredient_basis || 'Source record'}{p.base_registration
          ? ' · EPA ' + p.base_registration
          : ''}
      </dd>
      <dt class={facts.term()}>Status reported</dt>
      <dd class={facts.value()}>{p.status}</dd>
      <dt class={facts.term()}>First EPA registration date</dt>
      <dd class={facts.value()}>{fmt(p.first_registration_date)}</dd>
      <dt class={facts.term()}>EPA status date</dt>
      <dd class={facts.value()}>{fmt(p.status_date)}</dd>
      <dt class={facts.term()}>Workbook created</dt>
      <dd class={facts.value()}>{fmt(p.source_snapshot_date)}</dd>
      <dt class={facts.term()}>Latest EPA label date</dt>
      <dd class={facts.value()}>{fmt(p.latest_label_date)}</dd>
      <dt class={facts.term()}>Imported</dt>
      <dd class={facts.value()}>{fmt(p.imported_at || p.retrieved_at)}</dd>
      <dt class={facts.term()}>Source sheet row</dt>
      <dd class={facts.value()}>{p.source_row || 'Not supplied'}</dd>
    </dl>
    <div class="mt-5 flex flex-wrap gap-2.5 *:wrap-anywhere">
      <ExtLink url={p.source_url} text={p.source + ' record'} />{#if p.greenbook}<ExtLink
          url={p.greenbook.source_url}
          text="Greenbook record"
        />{/if}{#if p.cdms}<ExtLink url={p.cdms.source_url} text="CDMS labels / SDS" />{/if}<ExtLink
        url="https://ordspub.epa.gov/ords/pesticides/f?p=APPRIL_PUBLIC:2"
        text="EPA search"
      />
    </div>
    {#if p.cdms?.documents?.length}
      <p class="small muted">
        {#each p.cdms.documents as d, i (i)}{#if i}<br />{/if}<ExtLink
            url={d.url}
            text={documentTypeText(d.type) + (d.revision ? ' · ' + d.revision : '')}
          />{/each}
      </p>
    {/if}
    {#if p.cdms?.warnings?.length}
      <p class="small muted">
        {#each p.cdms.warnings as w, i (i)}{#if i}<br />{/if}{w}{/each}
      </p>
    {/if}
    {#if p.greenbook?.warnings?.length}
      <p class="small text-caution">
        {#each p.greenbook.warnings as w, i (i)}{#if i}<br />{/if}{w}{/each}
      </p>
    {/if}
  </Card>
</div>
