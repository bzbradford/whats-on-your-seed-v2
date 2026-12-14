<script lang="ts">
  import { getApp } from '../lib/context';
  import { allChosen } from '../lib/facets';
  import { s } from '../lib/format';
  import { moaCode, type IngredientFilter, type IngredientRow } from '../lib/ingredients';
  import { chemicalGroup, moaLabel, purposeIcon } from '../lib/product-facts';
  import FilterTag from './FilterTag.svelte';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';
  import Card from './ui/Card.svelte';
  import { factList, heading as headingLook, nameLink } from './ui/variants';

  // An ingredient card (PLAN 4h): the short name (opens the ingredient dialog), then
  // labelled rows of tags (purposes, FRAC / IRAC group, type), the chemical group and
  // mode of action, and the product count with the way into Explore. Tags toggle the
  // guide's filters. `level` is the name's heading level (4 or 5 inside group sections).
  let { row, level = 3 }: { row: IngredientRow; level?: number } = $props();
  const app = getApp();
  const a = $derived(row.info);
  const code = $derived(moaCode(row));
  const heading = $derived('h' + Math.min(Math.max(level, 2), 6));
  // Labelled rows ("Purpose:", "MOA:", "Type:"), the label column only as wide as it needs.
  const facts = factList();
  const term = facts.term({ class: 'pt-1.25 font-semibold' });
  const value = facts.value({ class: 'flex flex-wrap items-center gap-1.5 phone:mb-0' });

  const on = (field: IngredientFilter, value: string) =>
    allChosen(app.ingredientFilters[field], [value]);
  const toggle = (field: IngredientFilter, value: string) =>
    app.toggleIngredientFilter(field, [value]);

  function showProducts() {
    void app.showIngredientProducts(a.name, { sites: [...app.ingredientFilters.sites] });
  }
</script>

<Card as="article" class="flex flex-col p-6 phone:p-5" data-testid="ingredient-card">
  <svelte:element
    this={heading}
    class={headingLook({ level: 'section', class: 'mt-0 mb-3 wrap-anywhere' })}
  >
    <button
      class={nameLink()}
      data-ingredient={a.name}
      aria-haspopup="dialog"
      title={row.short === a.name ? undefined : a.name}
      onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
    >
      {row.short}
    </button>
  </svelte:element>
  <dl
    class={facts.root({
      class:
        'grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 phone:grid-cols-[auto_minmax(0,1fr)] phone:gap-y-1.5',
    })}
  >
    <dt class={term}>Purpose:</dt>
    <dd class={value} data-testid="purposes">
      {#each row.purposes as purpose (purpose)}<FilterTag
          label={purpose}
          pressed={on('purpose', purpose)}
          ontoggle={() => toggle('purpose', purpose)}
        >
          <Icon name={purposeIcon(purpose)} />{purpose}
        </FilterTag>{/each}
    </dd>
    <dt class={term}>MOA:</dt>
    <dd class={value} data-testid="moa">
      {#if code}
        {@const text = `${code.scheme} ${moaLabel(app.catalog.ingredient_reference, code.field, code.value)}`}
        <FilterTag
          tone="green"
          label={text}
          pressed={on(code.field, code.value)}
          ontoggle={() => toggle(code.field, code.value)}
        >
          {text}
        </FilterTag>
      {:else if row.reviewed}<span class="pt-1.25 text-ink-muted">
          No FRAC or IRAC group
        </span>{:else}<FilterTag
          tone="green"
          label="Not classified"
          pressed={on('review', 'awaiting')}
          ontoggle={() => toggle('review', 'awaiting')}
        >
          Not classified
        </FilterTag>{/if}
    </dd>
    <dt class={term}>Type:</dt>
    <dd class={value} data-testid="type">
      <FilterTag
        tone="info"
        label={row.type}
        pressed={on('type', row.type)}
        ontoggle={() => toggle('type', row.type)}
      >
        {row.type}
      </FilterTag>
    </dd>
  </dl>
  <p class="mt-3 mb-4 text-sm/[1.6] font-semibold text-ink">
    {#if row.reviewed}<FilterTag
        variant="subtle"
        label={a.classification}
        pressed={on('chemistry', chemicalGroup(a.classification))}
        ontoggle={() => toggle('chemistry', chemicalGroup(a.classification))}
      >
        {a.classification}
      </FilterTag>{:else}<span class="font-normal text-ink-muted italic">
        Classification awaiting review
      </span>{/if}
  </p>
  <footer
    class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.25 text-sm/[1.6]"
  >
    <span class="font-bold text-ink">In {row.shown} product{s(row.shown)}</span>
    <Button variant="quiet" size="sm" data-testid="show-products" onclick={showProducts}>
      Show in Explore →<span class="sr-only">
        ({row.shown} product{s(row.shown)} with {row.short}{app.ingredientResult.narrowed
          ? ' for the chosen crops'
          : ''})
      </span>
    </Button>
  </footer>
</Card>
