// Shared looks as Tailwind class lists (tailwind-variants), for the ui/ components, for
// Bits UI parts that render their own <button> and for links that look like buttons
// (pass `class={button(...)}`). Hover rules say `not-disabled:` so they work on <a> too. A `class`
// given by the caller is merged last and wins on conflicts (tailwind-merge), so callers
// add layout (margins, width) or a deliberate override, never a copy of a look.
import { tv, type VariantProps } from 'tailwind-variants';

/**
 * Buttons. Variants: `outline` (the default: white, outlined, green text: tool buttons,
 * secondary actions), `solid` (the primary action), `quiet` (no box until hovered: Reset,
 * Clear), `onDark` (quiet on dark green: the compare bar). Sizes: `md` (44px touch
 * target), `sm` (smaller text, same target), `xs` (32px, inside a table row), `toolbar`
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
      onDark: 'border-0 bg-transparent text-white not-disabled:hover:bg-dark-hover',
    },
    size: {
      md: 'min-h-11 px-3.5 py-2',
      xs: 'min-h-8 px-2 py-0.5 text-sm',
      sm: 'min-h-11 px-3 py-1.5 text-sm',
      toolbar: 'h-(--control-h) px-3 text-sm [&_.icon]:size-4.5',
      lg: 'min-h-11 gap-2.5 px-5 py-3 phone:flex-auto phone:px-3 phone:py-2.5 phone:text-sm narrow:px-2.5',
    },
  },
  defaultVariants: { variant: 'outline', size: 'md' },
});

export type ButtonVariants = VariantProps<typeof button>;

/**
 * Headings by level, in the heading font: `title` (a tab's or dialog's title, 30px),
 * `section` (a section or card title, 24px), `sub` (a sub-heading or a List row's name,
 * 18px). `tone`: brand green (default) or `ink` (a result count, a panel's own title).
 * Compose with nameLink for a name that opens its dialog:
 * `nameLink({ class: heading({ level: 'section' }) })`.
 */
export const heading = tv({
  base: 'font-heading font-bold',
  variants: {
    level: {
      title: 'text-3xl/tight',
      section: 'text-2xl/tight',
      sub: 'text-lg/tight',
    },
    tone: {
      brand: 'text-brand-700',
      ink: 'text-ink',
    },
  },
  defaultVariants: { level: 'section', tone: 'brand' },
});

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
    'text-xs/[1.4] font-semibold wrap-anywhere [&_.icon]:size-4',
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
      sm: 'rounded-sm px-1.5 py-px',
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

/**
 * A card or panel frame (Card.svelte): product and ingredient cards, dialog panels, the
 * reading tabs' sections.
 * Padding and layout are the caller's. `raised`: a soft shadow (product cards).
 * `selected`: a green ring (a product picked for comparison). `inset`: a soft box inside one.
 */
export const card = tv({
  base: 'rounded-lg border border-line-strong bg-surface-raised',
  variants: {
    raised: { true: 'shadow-card', false: '' },
    selected: { true: 'border-brand-600 ring-1 ring-brand-600', false: '' },
    /** A soft box inside a card or section (the guide's type cards, BMP items). */
    inset: { true: 'rounded-md border-line bg-surface-soft', false: '' },
  },
  defaultVariants: { raised: false, selected: false, inset: false },
});

export type CardVariants = VariantProps<typeof card>;

/**
 * A box with a bar on its left (Callout.svelte): `caution` for notices (missing data,
 * label warnings, the data-currency warning), `brand` for a highlighted fact or quote
 * (the data tiles, the citation, the matrix's context line). 14px text.
 */
export const callout = tv({
  base: 'rounded-md border border-l-4 px-4.5 py-3.5 text-sm/[1.6]',
  variants: {
    tone: {
      caution: 'border-caution-line border-l-caution-strong bg-caution-soft text-caution',
      brand: 'border-line border-l-brand-600 bg-surface-soft',
    },
  },
  defaultVariants: { tone: 'caution' },
});

export type CalloutVariants = VariantProps<typeof callout>;

/**
 * A small uppercase label above a value or a group: the "On this page" title, a card's
 * kicker, a tile's or type card's term, the matrix's section bands.
 */
export const eyebrow = tv({
  base: 'text-xs font-bold tracking-wider text-ink-muted uppercase',
});

/**
 * Label / value pairs on a <dl> (`root`, `term`, `value` slots). `columns`: the label in
 * its own column (one column on phones; the data facts, the panel facts, abbreviations);
 * `stacked`: label above value (the product dialog's details, the guide's type cards).
 */
export const factList = tv({
  slots: {
    root: 'm-0 grid text-sm/[1.6]',
    term: 'text-ink-muted',
    value: 'm-0 wrap-anywhere',
  },
  variants: {
    layout: {
      columns: {
        root: 'grid-cols-[minmax(8rem,max-content)_minmax(0,1fr)] gap-x-5 gap-y-1.5 phone:grid-cols-1 phone:gap-y-0',
        value: 'phone:mb-2',
      },
      stacked: {
        term: 'mt-3 first:mt-0',
        value: 'mt-0.5',
      },
    },
    /** Semibold values (the data facts): the value is what the reader scans for. */
    strong: { true: { value: 'font-semibold' }, false: {} },
  },
  defaultVariants: { layout: 'columns', strong: false },
});

/**
 * A popup's panel (select list, filter list, Download menu, the matrix picker's list):
 * portalled Bits parts take it as `class`. Its z-index is the page's popup level; never
 * printed (an open menu would repeat on every page).
 */
export const popupPanel = tv({
  base: 'z-(--z-popup) rounded-lg border border-line-popup bg-surface-raised font-sans text-sm/[1.4] text-ink shadow-popup print:hidden',
});

/**
 * An option row in a popup (`base`), highlighted by the pointer or the arrow keys
 * (`data-highlighted`; an outline in forced colours), bold when chosen (`data-selected`, or
 * `checked` in a multi-select, where aria-selected means ticked); `count`: the number of
 * products it would show.
 */
export const popupOption = tv({
  slots: {
    base: [
      'group/option flex min-h-9 cursor-pointer items-baseline rounded-md px-2.5 py-2',
      'data-highlighted:bg-brand-100 data-highlighted:text-brand-700',
      'data-selected:font-bold',
      'forced-colors:data-highlighted:outline-2 forced-colors:data-highlighted:outline-[Highlight]',
    ],
    count: [
      'ml-auto pl-3 font-normal text-ink-muted tabular-nums',
      'group-data-highlighted/option:text-inherit',
    ],
  },
  variants: {
    checked: { true: { base: 'font-bold' }, false: {} },
  },
  defaultVariants: { checked: false },
});

/** A tooltip (HeaderTip, portalled): white on dark green, at the page's tooltip level. */
export const tooltipPanel = tv({
  base: 'print:hidden z-(--z-tooltip) max-w-72 rounded-md bg-brand-900 px-2.5 py-2 font-sans text-sm/normal text-white shadow-popup',
});
