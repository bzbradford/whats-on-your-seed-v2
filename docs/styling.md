# Styling

Read this before changing styles, sticky parts or Bits UI controls. Tokens, breakpoints and stacking values are documented where they're defined, in `src/app.css`; the shared looks in `src/components/ui/variants.ts`.

**Goals for every change:** one value per role, one look per kind of element, little repeated CSS, and the shared tokens, toolbar and title band taken from `@cpn/ui` (`../cpn-tools-site/packages/cpn-ui`, pinned to a commit in `package.json`) rather than redefined here.

## Layers

`src/app.css` is the only stylesheet entry. Layers, lowest first: `theme < base < components < utilities`. **Unlayered CSS beats all of them**, and a component's scoped `<style>` (including its `:global()` rules) is unlayered. So:

- A scoped rule and a utility must never set the same property on one element.
- A class name that is also a Tailwind utility (`filter`, `table`, `hidden`, `container`) picks up the utility's styles. Don't use one as a semantic class.

## Values

- Tokens only: no raw hex, no radius, shadow or z-index outside the scales, nothing from Tailwind's stock palette. If a role is missing, add a token for it.
- Type sizes are Tailwind's standard steps. Text inputs stay 16px so phones don't zoom. The hero title's clamp is the one exception.
- `laptop:`, `tablet:`, `phone:`, `small:`, `narrow:` and `cards:` (a List shown as compact cards) are screen-only, so print keeps the desktop layout. `desktop:` and `wide:` match print too, and sort after `print:`, so `desktop:flex` beats `print:hidden`. In plain CSS, write `screen and (max-width: 700px)`.
- `pinned:` styles a pinned tab head and its contents; `embed:` the `?embed` layout.

## Shared looks

Use `src/components/ui/` for buttons, badges, cards, callouts, headings, fact lists and popups rather than writing the look again. A link or Bits part that should look like a button takes `class={button(...)}`. The caller's `class` is merged last: use it for layout or a deliberate override.

Looks that aren't components yet live in `src/styles/`: `field-controls.css`, `tags.css`, `list-table.css` (both List views), `doc.css` (reading tabs), `embed.css`. `base.css` holds element defaults, focus, scroll and page-wide print rules; preflight is the reset, so a list that needs bullets says `list-disc` and a heading sets its own size.

**Stay as CSS:** the sticky stack, portalled Bits parts, print, forced colors, pseudo-elements, and the List views' compact cards (phones; Explore up to 1100px).

## Lint

`better-tailwindcss/no-unknown-classes` fails on a class that is neither a utility nor styled by our CSS. Keep class strings in constants named `…Class`, so they're checked. A component's scoped class names count only in that component.

## Checking a change

A change meant to be invisible is checked with `scripts/style-snapshot.mjs`, which compares computed styles of two builds, including hover and focus (usage in its header).

## Sticky stack

`src/lib/sticky.ts`. The tab bar pins at every width. From 960px (`PIN_HEADS`) the visible tab's head pins under it as one compact row. The filter sidebar, List column headers and group headings sit below both.

- Pin state comes from a zero-height sentinel above each part, so shrinking can't unpin it.
- `--tabs-h` and `--head-h` publish **pinned** heights only, so offsets don't move while something pins. Only the visible tab's head may publish `--head-h`.
- `flowKeeper` gives back a pinned part's lost height as margin, so short pages can't loop between states.
- `:root { scroll-padding-top }` uses both variables, so focus, anchors and `scrollIntoView` land below the stack.
- Group headings publish `--group-head-h`; their section's items use it as `scroll-margin-top`. In List views they sit below the column headers via `--list-head-h`.
- Anything new that sticks goes below `var(--tabs-h) + var(--head-h)` and must not change those parts' pinned height.
- In `?embed` the body scrolls, not the window: use `scroller()`, never `window.scrollY`.
- The matrix's column headers are natively sticky while the table fits, and moved by script while it scrolls sideways.

## Bits UI

Used where native controls fall short: `Popover` (`FilterMultiSelect`), `Select` (`FilterSelect`), `ToggleGroup` (`ViewToggle`), `DropdownMenu` (`DownloadMenu`), `Tooltip` (`HeaderTip`). Checkbox groups, dates, `<dialog>` and print stay native.

- Style parts from a scoped wrapper with `:global(.part-class)`. Portalled parts need uniquely named global classes.
- `Select` treats `''` as "nothing selected", so every `FilterSelect` option needs a non-empty value.
- Popup lists lock page scrolling, so the sticky header they hang from can't move under them.
- Keyboard and screen-reader behaviour stays at least as good as native, covered in e2e.
