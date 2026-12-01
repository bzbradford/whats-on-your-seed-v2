<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Icon from './Icon.svelte';

  // The matrix's "Download ▾" menu (Bits UI DropdownMenu), as in Explore (DownloadMenu):
  // the comparison CSV and Print / Save PDF. The items keep the ids the old buttons had
  // (#matrix-export, #matrix-print). Items, separator and list reuse DownloadMenu's
  // global (portalled) classes; the trigger's look is repeated here (it is scoped there).
  let {
    disabled,
    onCsv,
    onPrint,
  }: {
    /** No products selected yet. */
    disabled: boolean;
    onCsv: () => void;
    onPrint: () => void;
  } = $props();
</script>

<span class="download">
  <DropdownMenu.Root>
    <DropdownMenu.Trigger id="matrix-download" class="download-trigger" {disabled}>
      <Icon name="download" />Download<span class="chevron" aria-hidden="true"></span>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="download-content" align="end" sideOffset={4} preventScroll>
        <DropdownMenu.Item id="matrix-export" class="download-item" onSelect={onCsv}>
          <Icon name="download" /><span>
            Comparison (CSV)<small>Every row, with sources and comparison notes</small>
          </span>
        </DropdownMenu.Item>
        <DropdownMenu.Separator class="download-separator" />
        <DropdownMenu.Item id="matrix-print" class="download-item" onSelect={onPrint}>
          <Icon name="print" /><span>
            Print / Save PDF<small>The matrix with every pest list expanded</small>
          </span>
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
    min-height: 40px;
    padding: 6px 12px;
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
  .download :global(.download-trigger:disabled) {
    opacity: 0.55;
    cursor: default;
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
  @media print {
    .download {
      display: none;
    }
  }
</style>
