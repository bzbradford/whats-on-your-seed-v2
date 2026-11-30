<script lang="ts">
  import { getApp } from '../lib/context';
  import { shortIngredientName } from '../lib/ingredient-names';
  import type { MatrixCell } from '../lib/matrix';
  import { purposeIcon, ref } from '../lib/product-facts';
  import ExploreTag from './ExploreTag.svelte';
  import ExtLink from './ExtLink.svelte';
  import Icon from './Icon.svelte';
  import LabelAction from './LabelAction.svelte';

  let { cell }: { cell: MatrixCell } = $props();
  const app = getApp();
  const view = $derived(cell.view);
  const reference = $derived(app.catalog.ingredient_reference || {});
</script>

{#if view.kind === 'text'}
  {#each view.text.split('\n') as line, i (i)}{#if i}<br />{/if}{line}{/each}
{:else if view.kind === 'muted'}
  <span class="muted">{view.text}</span>
{:else if view.kind === 'tags'}
  {#if view.tags.length}<span class="cell-tags">
      {#each view.tags as tag (tag.value)}{#if tag.look === 'purpose'}<ExploreTag
            field={tag.field}
            value={tag.value}
            label={tag.label}
            class="purpose-badge"
          >
            <Icon name={purposeIcon(tag.value)} />{tag.text}
          </ExploreTag>{:else if tag.look === 'safety'}<ExploreTag
            field={tag.field}
            value={tag.value}
            label={tag.label}
            class="safety-badge {tag.tone}"
          >
            {tag.text}
          </ExploreTag>{:else}<span class="cell-tag-text">
            <ExploreTag field={tag.field} value={tag.value} label={tag.label} variant="subtle">
              {tag.text}
            </ExploreTag>
          </span>{/if}{/each}
    </span>{:else}<span class="muted">{view.empty}</span>{/if}
  {#if view.note}<span class="cell-note small muted">{view.note}</span>{/if}
{:else if view.kind === 'ingredients'}
  {#if view.items.length}<ul class="cell-ingredients">
      {#each view.items as a, i (i)}
        <li>
          <button
            class="ingredient-pill"
            aria-haspopup="dialog"
            data-ingredient={a.name}
            title={shortIngredientName(a.name) === a.name ? undefined : a.name}
            onclick={() => app.openDialog({ kind: 'ingredient', name: a.name })}
          >
            <Icon name={purposeIcon(ref(reference, a).purpose)} />{shortIngredientName(a.name)}
          </button>
          <span class="small muted">{a.detail}</span>
        </li>
      {/each}
    </ul>{:else}<span class="muted">{view.empty}</span>{/if}
{:else if view.kind === 'links'}
  {#each view.links as l, i (i)}{#if i}<br />{/if}<ExtLink
      url={l.url}
      text={l.label}
    />{:else}{view.empty}{/each}
{:else if view.kind === 'pests'}
  {#if view.pests}
    <details class="matrix-pests">
      <summary>View EPA pest list</summary>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <p tabindex="0" role="region" aria-label="EPA pest list">{view.pests}</p>
    </details>
    <span class="small muted">Product-wide index; verify crop and pest on the label.</span>
  {:else}
    Not supplied
  {/if}
{:else}
  <LabelAction product={view.product} />
  <p class="small muted">{view.access.note}</p>
  {#if view.access.pdf}<ExtLink url={view.access.lookup} text="EPA label history" />{/if}
{/if}

<style>
  .cell-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
    align-items: baseline;
  }
  .cell-tags :global(.purpose-badge .icon) {
    width: 16px;
    height: 16px;
  }
  .cell-tag-text {
    min-width: 0;
  }
  .cell-note {
    display: block;
    margin-top: 6px;
  }
  .cell-ingredients {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .cell-ingredients li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
  }
  .cell-ingredients .ingredient-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 34px;
    padding: 4px 9px;
  }
  .cell-ingredients .ingredient-pill :global(.icon) {
    flex: none;
    width: 14px;
    height: 14px;
  }
</style>
