<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Icon from './Icon.svelte';

  // "Download ▾" (Bits UI DropdownMenu): the results CSV, the label-links CSV and printing,
  // in one compact control on the results toolbar row. The items keep the ids the old
  // buttons had (#export, #export-labels, #print-results). Another tab (the Ingredient
  // guide) passes its own `items` and ids instead.
  interface CsvItem {
    id: string;
    label: string;
    hint: string;
    onSelect: () => void;
    describedby?: string;
  }
  let {
    canExport,
    onResults,
    onLabels,
    onPrint,
    items,
    triggerId = 'download-menu',
    printId = 'print-results',
    class: className = '',
  }: {
    /** False before the catalog loads and when nothing matches. */
    canExport: boolean;
    onResults?: () => void;
    onLabels?: () => void;
    onPrint: () => void;
    /** CSV items in place of Explore's results and label-links files. */
    items?: CsvItem[];
    triggerId?: string;
    printId?: string;
    /** A class on the root, so a toolbar can lay its controls out by name. */
    class?: string;
  } = $props();
  const csvItems = $derived<CsvItem[]>(
    items ?? [
      {
        id: 'export',
        label: 'Results (CSV)',
        hint: 'All matching products, with sources',
        onSelect: () => onResults?.(),
      },
      {
        id: 'export-labels',
        label: 'Label links (CSV)',
        hint: 'EPA label PDF or lookup for every match',
        onSelect: () => onLabels?.(),
        describedby: 'label-help',
      },
    ],
  );
</script>

<span class="download {className}">
  <DropdownMenu.Root>
    <DropdownMenu.Trigger id={triggerId} class="download-trigger">
      <Icon name="download" />Download<span class="chevron" aria-hidden="true"></span>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="download-content" align="end" sideOffset={4} preventScroll>
        {#each csvItems as item (item.id)}
          <DropdownMenu.Item
            id={item.id}
            class="download-item"
            disabled={!canExport}
            aria-describedby={item.describedby}
            onSelect={item.onSelect}
          >
            <Icon name="download" /><span>{item.label}<small>{item.hint}</small></span>
          </DropdownMenu.Item>
        {/each}
        <DropdownMenu.Separator class="download-separator" />
        <DropdownMenu.Item id={printId} class="download-item" onSelect={onPrint}>
          <Icon name="print" /><span>Print this view</span>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
</span>

<style>
  .download :global(.download-trigger) {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    height: var(--control-h, 44px);
    min-height: 0;
    padding: 0 12px;
    border: 1px solid var(--tool-border);
    border-radius: 6px;
    background: #fff;
    color: var(--green-dark);
    font-size: 0.875rem;
    font-weight: 600;
  }
  .download :global(.download-trigger:hover:not(:disabled)),
  .download :global(.download-trigger[data-state='open']) {
    background: var(--hover-tint);
  }
  .download :global(.download-trigger .icon) {
    width: 18px;
    height: 18px;
  }
  .chevron {
    width: 7px;
    height: 7px;
    margin: 0 2px 3px;
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(45deg);
  }
  /* Portalled to <body>: global, uniquely named. */
  :global(.download-content) {
    z-index: 60;
    min-width: 15rem;
    padding: 4px;
    border: 1px solid var(--popup-border);
    border-radius: 8px;
    background: #fff;
    box-shadow: var(--popup-shadow);
    font: 0.9375rem/1.4 var(--font-body);
    color: var(--ink);
  }
  :global(.download-item) {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    min-height: 44px;
    padding: 8px 10px;
    border-radius: 5px;
    cursor: pointer;
    outline: none;
  }
  :global(.download-item .icon) {
    flex: none;
    width: 18px;
    height: 18px;
    margin-top: 1px;
    color: var(--green-dark);
  }
  :global(.download-item small) {
    display: block;
    color: var(--muted);
    font-size: 0.8125rem;
  }
  :global(.download-item[data-highlighted]) {
    background: var(--highlight);
    color: var(--green-dark);
  }
  :global(.download-item[data-disabled]) {
    opacity: 0.5;
    cursor: default;
  }
  :global(.download-separator) {
    height: 1px;
    margin: 4px 0;
    background: var(--line);
  }
  @media print {
    .download {
      display: none;
    }
  }
</style>
