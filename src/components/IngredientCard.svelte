<script lang="ts">
  import { getApp } from '../lib/context';
  import { s } from '../lib/format';
  import { moaCode, type IngredientRow } from '../lib/ingredients';
  import { chemicalGroup, moaLabel, purposeIcon } from '../lib/product-facts';
  import IngredientTag from './IngredientTag.svelte';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';
  import Card from './ui/Card.svelte';
  import { factList, heading as headingLook, nameLink } from './ui/variants';

  // An ingredient card: the short name (opens the ingredient dialog), then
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

  function showProducts() {
    void app.showIngredientProducts(a.name, { sites: [...app.ingredientFilters.sites] });
  }
</script>

<Card
  as="article"
  class="flex flex-col p-6 print:break-inside-avoid print:p-2.5 phone:p-5"
  data-testid="ingredient-card"
>
  <svelte:element
    this={heading}
    class={headingLook({
      level: 'section',
      class: 'mt-0 mb-3 wrap-anywhere print:mb-1 print:text-base',
    })}
  >
    <button
      class={nameLink({ class: 'print:min-h-0' })}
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
        'grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 print:gap-y-0.5 phone:grid-cols-[auto_minmax(0,1fr)] phone:gap-y-1.5',
    })}
  >
    <dt class={term}>Purpose:</dt>
    <dd class={value} data-testid="purposes">
      {#each row.purposes as purpose (purpose)}<IngredientTag field="purpose" value={purpose}>
          <Icon name={purposeIcon(purpose)} />{purpose}
        </IngredientTag>{/each}
    </dd>
    <dt class={term}>MOA:</dt>
    <dd class={value} data-testid="moa">
      {#if code}
        {@const text = `${code.scheme} ${moaLabel(app.catalog.ingredient_reference, code.field, code.value)}`}
        <IngredientTag field={code.field} value={code.value} tone="green" label={text}>
          {text}
        </IngredientTag>
      {:else if row.reviewed}<span class="pt-1.25 text-ink-muted">
          No FRAC or IRAC group
        </span>{:else}<IngredientTag
          field="review"
          value="awaiting"
          tone="green"
          label="Not classified"
        >
          Not classified
        </IngredientTag>{/if}
    </dd>
    <dt class={term}>Type:</dt>
    <dd class={value} data-testid="type">
      <IngredientTag field="type" value={row.type} tone="info">
        {row.type}
      </IngredientTag>
    </dd>
  </dl>
  <p class="mt-3 mb-4 text-sm/[1.6] font-semibold text-ink print:my-1">
    {#if row.reviewed}<IngredientTag
        field="chemistry"
        value={chemicalGroup(a.classification)}
        variant="subtle"
        label={a.classification}
      >
        {a.classification}
      </IngredientTag>{:else}<span class="font-normal text-ink-muted italic">
        Classification awaiting review
      </span>{/if}
  </p>
  <footer
    class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.25 text-sm/[1.6] print:pt-1"
  >
    <span class="font-bold text-ink">In {row.shown} product{s(row.shown)}</span>
    <Button
      variant="quiet"
      size="sm"
      class="print:hidden"
      data-testid="show-products"
      onclick={showProducts}
    >
      Show in Explore →<span class="sr-only">
        ({row.shown} product{s(row.shown)} with {row.short}{app.ingredientResult.narrowed
          ? ' for the chosen crops'
          : ''})
      </span>
    </Button>
  </footer>
</Card>
