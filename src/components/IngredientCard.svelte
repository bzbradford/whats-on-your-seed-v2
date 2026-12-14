<script lang="ts">
  import { getApp } from '../lib/context';
  import { allChosen } from '../lib/facets';
  import { s } from '../lib/format';
  import { moaCode, type IngredientFilter, type IngredientRow } from '../lib/ingredients';
  import { chemicalGroup, moaLabel, purposeIcon } from '../lib/product-facts';
  import FilterTag from './FilterTag.svelte';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';
  import { nameLink } from './ui/variants';

  // An ingredient card (PLAN 4h): the short name (opens the ingredient dialog), then
  // labelled rows of tags (purposes, FRAC / IRAC group, type), the chemical group and
  // mode of action, and the product count with the way into Explore. Tags toggle the
  // guide's filters. `level` is the name's heading level (4 or 5 inside group sections).
  let { row, level = 3 }: { row: IngredientRow; level?: number } = $props();
  const app = getApp();
  const a = $derived(row.info);
  const code = $derived(moaCode(row));
  const heading = $derived('h' + Math.min(Math.max(level, 2), 6));

  const on = (field: IngredientFilter, value: string) =>
    allChosen(app.ingredientFilters[field], [value]);
  const toggle = (field: IngredientFilter, value: string) =>
    app.toggleIngredientFilter(field, [value]);

  function showProducts() {
    void app.showIngredientProducts(a.name, { sites: [...app.ingredientFilters.sites] });
  }
</script>

<article class="ingredient-card guide-card" data-testid="ingredient-card">
  <svelte:element this={heading} class="card-name">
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
  <dl class="card-facts">
    <div>
      <dt>Purpose:</dt>
      <dd data-testid="purposes">
        {#each row.purposes as purpose (purpose)}<FilterTag
            label={purpose}
            pressed={on('purpose', purpose)}
            ontoggle={() => toggle('purpose', purpose)}
          >
            <Icon name={purposeIcon(purpose)} />{purpose}
          </FilterTag>{/each}
      </dd>
    </div>
    <div>
      <dt>MOA:</dt>
      <dd data-testid="moa">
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
        {:else if row.reviewed}<span class="none">No FRAC or IRAC group</span>{:else}<FilterTag
            tone="green"
            label="Not classified"
            pressed={on('review', 'awaiting')}
            ontoggle={() => toggle('review', 'awaiting')}
          >
            Not classified
          </FilterTag>{/if}
      </dd>
    </div>
    <div>
      <dt>Type:</dt>
      <dd data-testid="type">
        <FilterTag
          tone="info"
          label={row.type}
          pressed={on('type', row.type)}
          ontoggle={() => toggle('type', row.type)}
        >
          {row.type}
        </FilterTag>
      </dd>
    </div>
  </dl>
  <p class="classification">
    {#if row.reviewed}<FilterTag
        variant="subtle"
        label={a.classification}
        pressed={on('chemistry', chemicalGroup(a.classification))}
        ontoggle={() => toggle('chemistry', chemicalGroup(a.classification))}
      >
        {a.classification}
      </FilterTag>{:else}<span class="awaiting">Classification awaiting review</span>{/if}
  </p>
  <footer>
    <span class="product-count">In {row.shown} product{s(row.shown)}</span>
    <Button variant="quiet" size="sm" data-testid="show-products" onclick={showProducts}>
      Show in Explore →<span class="sr-only">
        ({row.shown} product{s(row.shown)} with {row.short}{app.ingredientResult.narrowed
          ? ' for the chosen crops'
          : ''})
      </span>
    </Button>
  </footer>
</article>

<style>
  /* ---- The Oct 19 ingredient card. */
  .ingredient-card {
    background: var(--color-surface-raised);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-md);
    padding: 22px;
  }
  .ingredient-card h3 {
    font: 700 24px/1.25 var(--font-heading);
    color: var(--color-brand-600);
    margin: 12px 0 2px;
  }
  .ingredient-card p {
    font-size: 13px;
    color: var(--color-ink-muted);
  }
  .ingredient-card .classification {
    font-weight: 600;
    color: var(--color-ink);
    min-height: 38px;
  }
  .ingredient-card footer {
    border-top: 1px solid var(--color-line);
    margin-top: 18px;
    padding-top: 13px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
  }
  .ingredient-card h3 {
    overflow-wrap: anywhere;
  }
  .ingredient-card p,
  .ingredient-card footer {
    font-size: 0.875rem;
  }
  .ingredient-card footer {
    flex-wrap: wrap;
    gap: 8px;
  }
  @media screen {
    .ingredient-card {
      border-radius: var(--radius-lg);
    }
    .ingredient-card {
      padding: 24px;
    }
    .ingredient-card h3 {
      margin-top: 16px;
      font-size: 1.75rem;
    }
    @media (prefers-reduced-motion: no-preference) {
      .ingredient-card {
        transition:
          background-color var(--default-transition-duration)
            var(--default-transition-timing-function),
          border-color var(--default-transition-duration) var(--default-transition-timing-function),
          box-shadow var(--default-transition-duration) var(--default-transition-timing-function);
      }
    }
    @media (max-width: 700px) {
      .ingredient-card {
        padding: 20px;
      }
    }
  }
  .guide-card {
    display: flex;
    flex-direction: column;
  }
  /* The name: the legacy card heading look, as a button that opens the dialog. */
  .guide-card .card-name {
    margin: 0 0 12px;
    font: 700 1.5rem/1.2 var(--font-heading);
    color: var(--color-brand-600);
    overflow-wrap: anywhere;
  }
  /* Labelled rows: "Purpose:", "MOA:", "Type:" then the tags. */
  .card-facts {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 6px 10px;
    margin: 0;
    font-size: 0.875rem;
  }
  .card-facts > div {
    display: contents;
  }
  .card-facts dt {
    padding-top: 5px;
    color: var(--color-ink-muted);
    font-weight: 600;
  }
  .card-facts dd {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 0;
  }
  .none {
    padding-top: 5px;
    color: var(--color-ink-muted);
  }
  .guide-card .classification {
    min-height: 0;
    margin: 12px 0 16px;
  }
  .classification :global(.filter-tag.subtle) {
    font-weight: 600;
    text-align: left;
  }
  .awaiting {
    color: var(--color-ink-muted);
    font-style: italic;
    font-weight: 400;
  }
  /* Equal-height cards: the footer sits at the bottom. */
  .guide-card footer {
    margin-top: auto;
    gap: 8px;
  }
  .product-count {
    font-weight: 700;
    color: var(--color-ink);
  }
</style>
