<script lang="ts">
  import { labelAccess, labelActionText } from '../lib/labels';
  import type { Product } from '../lib/types';
  import Icon from './Icon.svelte';
  import { button, textLink } from './ui/variants';

  // The product's label link: an outlined button (cards, dialog, matrix); `compact`: a plain
  // link with shorter visible text (the List view). Printed as plain text. `class`: layout.
  let {
    product,
    compact = false,
    class: className = '',
  }: { product: Product; compact?: boolean; class?: string } = $props();
  const access = $derived(labelAccess(product));
  const action = $derived(labelActionText(product, access, compact));
  const printClass = 'print:text-black';
</script>

<a
  class={compact
    ? textLink({
        class: [
          printClass,
          'text-sm/normal font-bold [&_.icon]:mr-1 [&_.icon]:size-3.5',
          className,
        ],
      })
    : button({
        size: 'sm',
        class: [
          printClass,
          'underline underline-offset-3 print:min-h-0 print:border-0 print:p-0',
          className,
        ],
      })}
  data-testid="label-action"
  data-label-link={product.id}
  href={action.href}
  target="_blank"
  rel="noopener noreferrer"
  aria-label={action.ariaLabel}
>
  <Icon name={access.pdf ? 'download' : 'search'} />{action.title}<span aria-hidden="true">↗</span>
</a>
