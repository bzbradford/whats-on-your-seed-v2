<script lang="ts" module>
  export interface DownloadItem {
    id: string;
    label: string;
    /** A second line under the label. */
    hint?: string;
    onSelect: () => void;
    describedby?: string;
  }
</script>

<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Icon from './Icon.svelte';
  import { button } from './ui/variants';

  // "Download ▾" (Bits UI DropdownMenu) on a tab's toolbar: its CSV files, then printing.
  // Each tab passes its items; they keep the ids the old buttons had (Explore: #export,
  // #export-labels, #print-results; the Ingredient guide: #ingredient-export,
  // #ingredient-print; the matrix: #matrix-export, #matrix-print). The button itself is
  // never disabled, so keyboard and screen-reader users can always find what it offers;
  // items that can't run yet are disabled in the list.
  let {
    triggerId,
    items,
    print,
    canExport = true,
    canPrint = true,
    iconOnPhone = false,
    class: className = '',
  }: {
    triggerId: string;
    /** The CSV files. */
    items: DownloadItem[];
    /** The print item, after a separator. */
    print: DownloadItem;
    /** False disables the CSV items (before the catalog loads, when nothing matches). */
    canExport?: boolean;
    /** False disables the print item (the matrix with no products). */
    canPrint?: boolean;
    /** On phones, the button shows only its icon and chevron ("Download" is read out). */
    iconOnPhone?: boolean;
    /** A class on the root, so a toolbar can lay its controls out by name. */
    class?: string;
  } = $props();
</script>

{#snippet itemText(item: DownloadItem)}
  <span>
    {item.label}{#if item.hint}<small>{item.hint}</small>{/if}
  </span>
{/snippet}

<span class="download {className}" class:icon-on-phone={iconOnPhone}>
  <DropdownMenu.Root>
    <DropdownMenu.Trigger id={triggerId} class={button({ size: 'toolbar' })}>
      <Icon name="download" /><span class="download-label">Download</span><span
        class="chevron"
        aria-hidden="true"
      ></span>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        class="popup-panel download-content"
        align="end"
        sideOffset={4}
        preventScroll
      >
        {#each items as item (item.id)}
          <DropdownMenu.Item
            id={item.id}
            class="download-item"
            disabled={!canExport}
            aria-describedby={item.describedby}
            onSelect={item.onSelect}
          >
            <Icon name="download" />{@render itemText(item)}
          </DropdownMenu.Item>
        {/each}
        <DropdownMenu.Separator class="download-separator" />
        <DropdownMenu.Item
          id={print.id}
          class="download-item"
          disabled={!canPrint}
          onSelect={print.onSelect}
        >
          <Icon name="print" />{@render itemText(print)}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
</span>

<style>
  .chevron {
    width: 7px;
    height: 7px;
    margin: 0 2px 3px;
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(45deg);
  }
  /* A crowded phone toolbar: icon and chevron only; the label stays for screen readers. */
  @media screen and (max-width: 700px) {
    .icon-on-phone .download-label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  /* Portalled to <body>: global, uniquely named. */
  :global(.download-content) {
    min-width: 15rem;
    padding: 4px;
  }
  :global(.download-item) {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    min-height: 44px;
    padding: 8px 10px;
    border-radius: var(--radius-md);
    cursor: pointer;
    outline: none;
  }
  :global(.download-item .icon) {
    flex: none;
    width: 18px;
    height: 18px;
    margin-top: 1px;
    color: var(--color-brand-700);
  }
  :global(.download-item small) {
    display: block;
    color: var(--color-ink-muted);
    font-size: 0.8125rem;
  }
  :global(.download-item[data-highlighted]) {
    background: var(--color-brand-100);
    color: var(--color-brand-700);
  }
  :global(.download-item[data-disabled]) {
    opacity: 0.5;
    cursor: default;
  }
  :global(.download-separator) {
    height: 1px;
    margin: 4px 0;
    background: var(--color-line);
  }
  @media print {
    .download {
      display: none;
    }
  }
</style>
