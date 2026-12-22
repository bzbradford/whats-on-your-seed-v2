<script lang="ts">
  import { getApp } from '../lib/context';
  import type { MatrixCell } from '../lib/matrix';
  import { purposeIcon, purposeParts } from '../lib/product-facts';
  import ExploreTag from './ExploreTag.svelte';
  import ExtLink from './ExtLink.svelte';
  import IngredientPill from './IngredientPill.svelte';
  import Icon from './Icon.svelte';
  import LabelAction from './LabelAction.svelte';
  import { signalBadgeTone } from './ui/variants';

  let { cell }: { cell: MatrixCell } = $props();
  const app = getApp();
  const view = $derived(cell.view);

  /** The pest list, as the viewer left it; printing opens it meanwhile. */
  let pestsOpen = $state(false);
</script>

{#if view.kind === 'text'}
  {#each view.text.split('\n') as line, i (i)}{#if i}<br />{/if}{line}{/each}
{:else if view.kind === 'muted'}
  <span class="muted">{view.text}</span>
{:else if view.kind === 'tags'}
  {#if view.tags.length}<span class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1.5">
      {#each view.tags as tag (tag.value)}{#if tag.look === 'purpose'}<ExploreTag
            field={tag.field}
            patch={{ purpose: purposeParts(tag.value) }}
            label={tag.label}
          >
            <Icon name={purposeIcon(tag.value)} />{tag.text}
          </ExploreTag>{:else if tag.look === 'safety'}<ExploreTag
            field={tag.field}
            value={tag.value}
            label={tag.label}
            tone={signalBadgeTone(tag.tone ?? '')}
          >
            {tag.text}
          </ExploreTag>{:else}<span class="min-w-0">
            <ExploreTag field={tag.field} value={tag.value} label={tag.label} variant="subtle">
              {tag.text}
            </ExploreTag>
          </span>{/if}{/each}
    </span>{:else}<span class="muted">{view.empty}</span>{/if}
  {#if view.note}<span class="small muted mt-1.5 block">{view.note}</span>{/if}
{:else if view.kind === 'ingredients'}
  {#if view.items.length}<ul class="m-0 grid list-none gap-2 p-0">
      {#each view.items as a, i (i)}
        <li class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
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
    <details
      bind:open={
        () => app.printing || pestsOpen,
        (open) => {
          if (!app.printing) pestsOpen = open;
        }
      }
    >
      <summary class="min-h-11 cursor-pointer py-2.5 font-semibold">View EPA pest list</summary>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <p
        tabindex="0"
        role="region"
        aria-label="EPA pest list"
        class="max-h-60 overflow-auto whitespace-pre-wrap print:max-h-none print:overflow-visible"
      >
        {view.pests}
      </p>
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
