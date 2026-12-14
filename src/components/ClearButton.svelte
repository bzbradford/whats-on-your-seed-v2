<script lang="ts">
  // The × that puts a field control back to its default (FilterSelect, FilterMultiSelect).
  // A sibling of the control's button (buttons can't nest), drawn over its right end,
  // between the text and the chevron; the parent is the control's `relative` wrapper.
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

<button
  type="button"
  class={[
    'absolute top-1/2 right-7 grid size-6.5 -translate-y-1/2 place-items-center rounded-full',
    'text-xl/none font-semibold text-brand-700 hover:bg-brand-200',
  ]}
  {id}
  aria-label={label}
  {title}
  onclick={onclear}
>
  <span aria-hidden="true">×</span>
</button>
