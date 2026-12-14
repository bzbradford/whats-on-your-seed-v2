// Shared looks as Tailwind class lists (tailwind-variants), for the ui/ components, for
// Bits UI parts that render their own <button> and for links that look like buttons
// (pass `class={button(...)}`). Hover rules say `not-disabled:` so they work on <a> too. A `class`
// given by the caller is merged last and wins on conflicts (tailwind-merge), so callers
// add layout (margins, width) or a deliberate override, never a copy of a look.
import { tv, type VariantProps } from 'tailwind-variants';

/**
 * Buttons. Variants: `outline` (the default: white, outlined, green text: tool buttons,
 * secondary actions), `solid` (the primary action), `quiet` (no box until hovered: Reset,
 * Clear). Sizes: `md` (44px touch target), `sm` (smaller text, same target), `toolbar`
 * (the toolbar row's --control-h: 44px, 40px in a pinned head), `lg` (the hero).
 * Buttons that read as text use nameLink or textLink below.
 */
export const button = tv({
  base: [
    'inline-flex items-center justify-center gap-2 rounded-md font-semibold no-underline',
    'transition-colors disabled:cursor-default disabled:opacity-50',
  ],
  variants: {
    variant: {
      outline: [
        'border border-control bg-surface-raised text-brand-700',
        'not-disabled:hover:border-control-hover not-disabled:hover:bg-brand-50',
        'data-[state=open]:bg-brand-50',
      ],
      solid: [
        'border border-brand-600 bg-brand-600 text-white',
        'not-disabled:hover:border-brand-700 not-disabled:hover:bg-brand-700',
      ],
      quiet: 'border-0 bg-transparent text-brand-700 not-disabled:hover:bg-brand-50',
    },
    size: {
      md: 'min-h-11 px-3.5 py-2',
      sm: 'min-h-11 px-3 py-1.5 text-sm',
      toolbar: 'h-(--control-h) px-3 text-sm [&_.icon]:size-4.5',
      lg: 'min-h-11 gap-2.5 px-5 py-3 phone:flex-auto phone:px-3 phone:py-2.5 phone:text-sm narrow:px-2.5',
    },
  },
  defaultVariants: { variant: 'outline', size: 'md' },
});

export type ButtonVariants = VariantProps<typeof button>;

/**
 * A record's name as a button that opens its dialog (card titles, List rows, matrix
 * columns, the product dialog's ingredients): the heading's own font and colour,
 * underlined on hover.
 */
export const nameLink = tv({
  base: 'text-left underline decoration-transparent underline-offset-4 transition-colors not-disabled:hover:decoration-current',
});

/**
 * A link-like button inside text or a list ("+2 more", the ingredient dialog's products,
 * a matrix cell's tag): underlined green text, a light tint on hover.
 */
export const textLink = tv({
  base: 'rounded-sm text-left text-brand-700 underline underline-offset-3 not-disabled:hover:bg-brand-50',
});

/**
 * Badges: purposes, signal words, chips (crops, groups, FRAC/IRAC codes), ingredient
 * types, record flags. One shape; the tone says what kind of fact it is (`neutral`, `green`
 * for chips, `caution` for WARNING / restricted use / missing data, `danger` for DANGER,
 * `info` for ingredient types). `interactive`: a tag that toggles or opens a filter
 * (FilterTag, ExploreTag, an applied-filter chip) gets a darker hover. `sm`: inside a
 * List row.
 */
export const badge = tv({
  base: [
    'inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-left',
    'text-[0.8125rem]/[1.4] font-semibold wrap-anywhere [&_.icon]:size-4',
  ],
  variants: {
    tone: {
      neutral: 'border-line-strong bg-surface-tint text-ink-soft',
      green: 'border-line-strong bg-brand-50 text-ink-soft',
      caution: 'border-caution-border bg-caution-bg text-caution',
      danger: 'border-danger-line bg-danger-bg text-danger',
      info: 'border-info-line bg-info-bg text-info',
    },
    size: {
      md: '',
      sm: 'rounded-sm px-1.5 py-px text-xs',
    },
    interactive: { true: 'cursor-pointer transition-colors', false: '' },
  },
  compoundVariants: [
    {
      interactive: true,
      tone: ['neutral', 'green', 'info'],
      class: 'not-aria-disabled:hover:border-control-hover not-aria-disabled:hover:bg-brand-100',
    },
    {
      interactive: true,
      tone: 'caution',
      class:
        'not-aria-disabled:hover:border-caution-strong not-aria-disabled:hover:bg-caution-hover',
    },
    {
      interactive: true,
      tone: 'danger',
      class: 'not-aria-disabled:hover:border-danger-strong not-aria-disabled:hover:bg-danger-hover',
    },
  ],
  defaultVariants: { tone: 'neutral', size: 'md', interactive: false },
});

export type BadgeVariants = VariantProps<typeof badge>;
export type BadgeTone = NonNullable<BadgeVariants['tone']>;

/** A signal word's badge tone (`signalTone()`: '' | 'danger' | 'warning'). */
export function signalBadgeTone(tone: '' | 'danger' | 'warning'): BadgeTone {
  return tone === 'danger' ? 'danger' : tone === 'warning' ? 'caution' : 'neutral';
}
