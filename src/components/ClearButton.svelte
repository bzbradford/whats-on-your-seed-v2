<script lang="ts">
  // The × that puts a field control back to its default (FilterSelect, FilterMultiSelect).
  // A sibling of the control's button (buttons can't nest), drawn over its right end,
  // between the text and the chevron; the parent is `.field-control` (position: relative).
  let {
    id,
    label,
    title,
    onclear,
  }: {
    id: string;
    /** The accessible name ("Clear Group by", "Clear Crop filter"). */
    label: string;
    title: string;
    onclear: () => void;
  } = $props();
</script>

<button type="button" class="field-clear" {id} aria-label={label} {title} onclick={onclear}>
  <span aria-hidden="true">×</span>
</button>

<style>
  .field-clear {
    position: absolute;
    top: 50%;
    right: 28px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    min-height: 26px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--color-brand-700);
    font-size: 1.25rem;
    line-height: 1;
    transform: translateY(-50%);
  }
  .field-clear:hover {
    background: var(--color-brand-200);
  }
</style>
