<script lang="ts">
  import type { MatrixCell } from '../lib/matrix';
  import { purposeIcon } from '../lib/product-facts';
  import ExploreTag from './ExploreTag.svelte';
  import ExtLink from './ExtLink.svelte';
  import IngredientPill from './IngredientPill.svelte';
  import Icon from './Icon.svelte';
  import LabelAction from './LabelAction.svelte';

  let { cell }: { cell: MatrixCell } = $props();
  const view = $derived(cell.view);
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
          <IngredientPill ingredient={a} compact />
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
  .matrix-pests summary {
    cursor: pointer;
    font-weight: 600;
  }
  .matrix-pests p {
    max-height: 240px;
    overflow: auto;
    white-space: pre-wrap;
  }
  @media print {
    .matrix-pests p {
      max-height: none;
      overflow: visible;
    }
  }
  .matrix-pests summary {
    min-height: 44px;
    padding-block: 10px;
  }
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
</style>
