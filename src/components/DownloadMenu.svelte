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
  import { button, popupOption, popupPanel } from './ui/variants';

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

  // A menu item: the option look, a touch-sized row with its icon and a hint line.
  const itemClass = popupOption().base({
    class: [
      'min-h-11 items-start gap-2.5 outline-none',
      'data-disabled:cursor-default data-disabled:opacity-50',
      '[&_.icon]:mt-px [&_.icon]:size-4.5 [&_.icon]:flex-none [&_.icon]:text-brand-700',
    ],
  });
</script>

{#snippet itemText(item: DownloadItem)}
  <span>
    {item.label}{#if item.hint}<small class="block text-xs text-ink-muted">{item.hint}</small>{/if}
  </span>
{/snippet}

<span class={['print:hidden', className]}>
  <DropdownMenu.Root>
    <DropdownMenu.Trigger id={triggerId} class={button({ size: 'toolbar' })}>
      <Icon name="download" /><span class={[iconOnPhone && 'phone:sr-only']}>Download</span><span
        class="field-chevron"
        aria-hidden="true"
      ></span>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        class={popupPanel({ class: 'min-w-60 p-1' })}
        align="end"
        sideOffset={4}
        preventScroll
      >
        {#each items as item (item.id)}
          <DropdownMenu.Item
            id={item.id}
            class={itemClass}
            disabled={!canExport}
            aria-describedby={item.describedby}
            onSelect={item.onSelect}
          >
            <Icon name="download" />{@render itemText(item)}
          </DropdownMenu.Item>
        {/each}
        <DropdownMenu.Separator class="my-1 h-px bg-line" />
        <DropdownMenu.Item
          id={print.id}
          class={itemClass}
          disabled={!canPrint}
          onSelect={print.onSelect}
        >
          <Icon name="print" />{@render itemText(print)}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
</span>
