# Tailwind v4 migration

_Started 2026-12-14, branch `tailwind`._

**Why.** A CPN parent site will house this tool beside the other CPN web tools. Those tools
already use Tailwind v4, so this app moves back to it (it was removed 2026-12-01, when no
component used it). The reference is the Fungicide ROI app, `../cpn-roi-app/web`: its
`src/app.css` (`@theme` tokens), `eslint.config.js` (better-tailwindcss rules), `.prettierrc`
(Tailwind class sorting) and `src/components/AppHeader.svelte`. Unifying the header across
the apps comes later, but the conversion should leave it easy to share.

**Goals for the whole migration** (agreed with the maintainer):

1. Styles are consistent across the app: one value per role (colour, radius, type step,
   spacing, shadow, z-index), and one look per kind of element.
2. As little repeated code as is feasible: fold duplicated looks together, don't
   transliterate each copy into utilities.
3. Reusable components where they make sense (buttons, badges, callouts, cards, fact
   lists, popups), so each look is defined once.
4. Tokens and names follow the ROI app, so a shared theme (and later a shared header) can
   be extracted into a package for the parent site.

## Stage 1: set up, no visual change (done 2026-12-14)

- `src/app.css` is the one stylesheet entry. Layers, lowest first:
  `theme < base < components < utilities`; base.css is in `base`, the shared sheets
  (field-controls, tags, list-table, doc, embed) in `components`. Component `<style>`
  blocks stay unlayered, so they beat every layer: **a scoped rule and a utility must not
  set the same property on one element**. Convert a component's rules as a whole.
- Tailwind's preflight is on since step 9 (see its notes). Utilities scan `src/` only
  (`source('.')`).
- Tokens: an `@theme static` block with the ROI app's names (`brand-50/100/600/700/800`,
  `accent`, `yellow`, `surface`, `surface-raised`, `ink`, `ink-muted`, `line`, `control`)
  plus this app's extra roles (`surface-soft`, `cream`, `ink-soft`, `line-soft`,
  `line-popup`, `control-strong`, `hover`, `row-hover`, `highlight`, `in-use`,
  `in-use-hover`, `thead`, `caution`, `caution-bg`, `shadow-popup`). The old `--green`,
  `--ink`, `--muted` … variables and `tokens.css` are gone; scoped CSS reads
  `var(--color-…)`. The print-only colour values (slightly different inks and lines) went
  with them: print now uses the screen values. The values already matched the ROI app.
- Lint: `better-tailwindcss` with the ROI app's rules, plus `no-unknown-classes`: every
  class is a Tailwind utility or one our CSS styles (replaces `svelte/no-unused-class-name`,
  which can't know utilities; it also now checks class props on components, which found two
  dead classes). Prettier sorts classes (`prettier-plugin-tailwindcss`).
- Name collisions: a semantic class that is also a utility name gets the utility's styles.
  Explore's sidebar `.filter` became `.filter-panel`. `sr-only` is both ours (base.css) and
  Tailwind's; equivalent.
- `scripts/style-snapshot.mjs` records the computed style of every element (and while
  hovering and focusing each kind of control) across ~30 scenarios, and diffs two runs.
  Stage 1 was checked with it (see the script header for the commands). Use it for every
  step of stage 2: `--summary` groups the changes by element and property (sizes and
  positions left out), which is what to read first.

## Stage 2: convert, consolidating as we go

### Decisions (Ben, 2026-12-14)

- **This app leads the shared look.** Use tailwind-variants and build shared components
  here freely; they move to the ROI app or to a shared components package (probably in
  the parent site) later. Keep the token names compatible with the ROI app.
- **Type scale: Tailwind's standard sizes only** (`text-xs` 12, `text-sm` 14, `text-base`
  16, `text-lg` 18, `text-xl` 20, `text-2xl` 24, `text-3xl` 30 …), as in the ROI app. When
  converting a rule: reading text at 13px (panel and card text, notes, table cells) → 14;
  badges, chips, small metadata and column headers at 13px → 12; 15px → 14 for controls
  and popups, 16 for reading text; 11px and below → 12 (print rules may keep pt sizes);
  17px → 16 or 18 by role; headings to the nearest step that keeps same-level headings
  equal. Text inputs stay 16px (`text-base`) so phones don't zoom on focus.
- **One card frame** (`card`): 8px corners (what every card already shows on screen),
  `line-strong` border, white; `raised` adds the card shadow (product cards), `selected`
  the green ring (a product picked for comparison). Padding is the caller's.

### Wave A primitives (`src/components/ui/variants.ts`)

`card` / `Card.svelte`, `callout` / `Callout.svelte` (`caution`: notices; `brand`: a
highlighted fact or quote, e.g. the data tiles, citation, matrix context line), `eyebrow`
(small uppercase label), `factList` (slots `root` / `term` / `value`; `columns` or
`stacked`), `popupPanel` and `popupOption` (slots `base` / `count`) for the portalled
Bits parts. Badges are 12px now (the `sm` size keeps its smaller padding). A step that
needs another primitive reports it to the lead rather than adding one; a step may delete
base.css or shared-sheet rules its files no longer use (`.notice`, `.panel`,
`.section-intro`, `.popup-panel` …) once nothing else uses them, and says so.

Each step: flatten the component's CSS to its final values (most files restate selectors
in later "accessibility" and `@media screen` passes), fold duplicates into tokens and
shared components, then move what fits to utilities. A step that only moves CSS to
utilities should be snapshot-identical; consolidation (one hover tint instead of seven)
changes the look slightly and goes to the maintainer for review in `pnpm dev`.

Leave as CSS: the sticky stack (PinnedHead, `.pinned` / `.stuck` rules, GroupHeading,
sticky `thead`, the matrix's scripted header variables), Bits UI portalled parts (uniquely
named globals), print / forced-colors / reduced-motion rules, `?embed`, the List views'
phone-card transformation in list-table.css, the matrix's zebra and section bands,
counters and other pseudo-element rules.

### Waves

Steps run in waves; each agent works in its own worktree on only its files, runs `pnpm
check`, `pnpm lint`, `pnpm test` and the style diff (ports 41n0 / 41n1 for agent n), commits
on its branch and reports the `--summary` sorted into intended and unintended changes.
The lead merges, re-runs the diff, writes Ben a "what to look at in `pnpm dev`" list, and
after his OK runs `pnpm test:e2e`, commits and updates PLAN.md, this doc and HANDOFF.md.

| Wave                  | Who    | Steps                                                               |
| --------------------- | ------ | ------------------------------------------------------------------- |
| A                     | lead   | the primitives above (only the lead edits `variants.ts`, `app.css`) |
| B (parallel)          | agents | B1 step 2, B2 step 3, B3 step 5                                     |
| C (parallel, after B) | agents | C1 step 4, C2 step 7                                                |
| D                     | lead   | step 6, then 8, then 9                                              |

### Notes from wave B (steps 2, 3, 5)

- Each section of the reading tabs is `<Card as="section" class="doc-section">`; doc.css
  keeps the section defaults (padding, h3/h4, muted 14px text, 80ch measure, `.doc-table`)
  so 16 sections don't repeat them.
- `factList({ strong: true })` for semibold values (the data facts); callouts and fact
  lists use `text-sm/[1.6]`. `popupOption({ checked })` bolds a ticked multi-select row
  (aria-selected follows the highlight in the matrix picker, so it can't mean bold);
  options get a forced-colours outline from the variant.
- `.field-trigger` (+ `.active`, `.in-use`), `.field-label`, `.field-chevron` stay in
  field-controls.css until there is a `fieldTrigger` variant.
- TabIntro takes `title`, `intro` or children, `titleId`, `focusTitle`, `printed`,
  `actions`. ProductsTab, IngredientsTab (step 6) and MatrixTab (step 7) still hand-roll
  their intro: swap them, then delete `.section-intro` from base.css (done in step 6).
- Added before wave C (`4baa310`): `heading`, button `onDark` / `xs`, `card({ inset })`,
  `tooltipPanel`, `small:`. Still open: `fieldTrigger`, one text-input look,
  `DocSection.svelte`. Originally asked for: `nameLink` sizes (List row 18px,
  card title, matrix column), a quiet button on dark green (sort headers, compare bar), a
  compact in-table button size, a tooltip panel, `fieldTrigger`, one text-input look, a
  soft inset card (`card({ inset })`), a `small:` (420px) variant, `DocSection.svelte`,
  and LabelAction `compact` owning its plain-link look (step 4).

### Notes from wave C (steps 4, 7)

- Cards and dialog panels are `card`; product cards `raised` / `selected`. Card titles
  `heading({ level: 'section' })`, dialog titles `title`, all dialog h3s `section`.
- The product dialog's missing-ingredient warning is a caution `Callout` and now prints
  with the dialog (base.css hid `.notice` in print): the missing/unreviewed flags should
  survive on paper.
- LabelAction is `button({ size: 'sm' })`; its `compact` look (List, matrix) is `textLink`.
- The matrix uses TabIntro; its scripted sticky header, bands and zebra stay CSS. The
  compare bar's fixed positioning stays CSS (script reads it for `--comparison-clearance`).
- Asked for: a round icon button (`button` size `icon`, used by the matrix ×), a `tone` on
  `heading` (brand / ink / inherit), a compact `factList` layout (auto label column kept
  on phones: IngredientCard's Purpose / MOA / Type rows), a screen-only ≤1100px variant
  (ProductCard uses `max-[1100px]:`). Explore's count (20px) vs the matrix count (24px):
  match in step 6.

### Notes from step 6 (tab heads)

- Explore and the Ingredient guide use TabIntro (titles 32 → 30px, intro 15 → 16px; phones
  28 → 30px); `.section-intro` is gone from base.css.
- `pinned:` variant (app.css): a pinned tab head (`.tab-head.pinned`, screen only) and
  anything in it. Replaces the `:global(.results-head.pinned) .row` rules and PinnedHead's
  reach into its children: SearchBox / field labels `pinned:sr-only`, the count
  `pinned:text-base`. PinnedHead's own CSS is only the sticky stack.
- Child overrides became props: `FilterMultiSelect` `compact` (filter bar, phone panel) and
  `class` (its margins); toolbar layout by utilities on each control's `class` (no more
  `.control-sort` …); `ResultStatus` and `AppliedChips` take `class` (margins per tab);
  PinnedHead binds its `sentinel` (no class lookup). Group sections' scroll margin is
  `**:scroll-mt-(--group-head-h,…)` on the cards (no `.product` hook).
- `heading` got `tone` (`brand` / `ink`). Result counts (Explore, guide, matrix) are
  `heading({ level: 'sub', tone: 'ink' })`, 18px (were 20 / 20 / 24px); the filter
  sidebar's title too (was 20px). Group by headings over cards are `section` (22 → 24px),
  in a List `sub` (trait sub-headings 16px); their counts 14px, in a List 12px.
- Type scale: the distributor toggle 15 → 14px, its help 13 → 12px, the sidebar's scope
  note 13 → 14px. The group heading's own 2px focus ring gave way to the global one.
- Gotchas: `desktop:` / `wide:` match print and sort after `print:`, so `desktop:flex`
  beats `print:hidden` (the sidebar's flex layout moved into its screen-only CSS). e2e
  checks the state class with `PINNED` (fixture.ts): a bare `/pinned/` matches the
  `pinned:` utilities too.
- Fixed on the way: clicking the chosen Cards / List item toggled its look off (the
  ToggleGroup's value wasn't bound); it now binds through a getter/setter that ignores ''.
- Kept as scoped CSS (sticky stack): the sidebar's sticky top, max-height and flex column
  (ProductsTab), GroupHeading's sticky position, PinnedHead.

### Notes from step 8 (App.svelte)

- App.svelte is the shell only: `AppHeader` (logo and tool name, the candidate for the CPN
  tools' shared header), `Hero` and `TabBar` (tablist keys, sticky state) are components;
  the skip link and toast are utilities in App. The root `scroll-padding-top` moved to
  base.css. ~800 lines of layered overrides (Oct 19 base, screen redesign, 4a.2 hero) are
  now one set of utilities per element.
- `embed:` variant (app.css) for `html[data-view='embed']`: the hero's slim banner.
- The tool name and hero eyebrow are `eyebrow` (12px, tracking 0.05em; were 12px at
  0.12–0.13em, 10 / 9px on phones); the hero intro 17 → 18px (16px on phones); the data
  line 13 → 12px; tab labels 14px from 1100px down, phones included (were 13 / 12px).
  The hero title keeps its fluid clamp (a display size, the one exception to the steps).
- The tab sentinel is found by `data-tabs-sentinel` (page-dom.ts), not a class. The stuck
  bar's border stays CSS (`.tabs.stuck`); its padding and margins switch in the class list
  (`stuck` state), so they beat the phone values without specificity.

### Notes from step 8 follow-up (print)

- Pages print portrait on the reader's paper; the List views and the matrix use a
  landscape `@page wide`, set on body (`body:has(...)`, base.css) so the header and the
  table share it (a named page on `#matrix` started a new page after the header). An open
  dialog prints portrait.
- `popupPanel` and `tooltipPanel` are `print:hidden`: the Download menu is still open when
  the print dialog appears, and a fixed popup repeats on every page.
- `tablet:` (screen, ≤ 1100px) replaces `max-[1100px]:`, so a printed page (about 740px
  wide) keeps the desktop card layout (ingredients and crops side by side). Product cards
  print tighter (`print:` paddings, 16px titles, no Compare button, not split across
  pages); the List drops its Compare column in print.

### Notes from step 9 (preflight)

- `tailwindcss/preflight.css` is imported into layer `base`, before base.css. base.css lost
  what preflight covers (box-sizing, body margin, the button and input reset, table
  collapse, placeholder opacity, `[hidden]`) and puts back what the app relies on:
  paragraph margins (1em), `dialog { margin: auto }` (centring), `svg` inline at the
  baseline (preflight makes it a block), link underline, the button cursor.
- Lists that show markers say so: `list-disc` / `list-decimal` (matrix notes, the
  dialog's supplemental labels, the Sources "How to use it" steps). `.empty h3` sets its
  size (18.72 → 18px, the one visible change).
- Checked with the style snapshot (33 scenarios, hover and focus): apart from the empty
  state's heading, the differences are invisible (tap highlight, tab-size, text-size-adjust,
  `border-style: solid` at width 0, `appearance: button`, pseudo-element box-sizing
  without padding, checkbox text colour, the root's font family).
- Not added: `@tailwindcss/forms` (the ROI app uses it). Our form controls are Bits parts
  and a few native checkboxes styled with `accent-*`; revisit when a native text input or
  select needs a look.

### Branch review (2026-12-14, three agents; fixes in one commit)

- `tablet:` was defined after `phone:`, so on phones the tablet values won (wider phone
  tabs). The max-width variants are now defined widest first (app.css says why).
- The product dialog's ingredient buttons had lost the 44px touch target (main's global
  `button { min-height: 44px }` went in step 1): `min-h-11`. Other plain buttons set
  their own height or had none on main.
- The pinned count is `pinned:text-base/tight` (plain `text-base` brought line-height 1.5).
- Ingredient pills print small again (tags.css print rule: no touch height, lighter frame).
- Lint: a component's scoped class names only count in that component (`:global()` and
  src/styles names everywhere); class strings in `…Class` constants are checked (the
  constants were renamed to match).
- base.css: one rule per look (`.shell`, `.notice`, `.small`, tables; the overridden
  duplicates and `td ul` are gone), phone rules screen-only. Side effect: printed body
  text is now the intended 10pt (a later `body { font-size: 1rem }` used to override it).
- The matrix prints landscape only with a table (`.matrix-table`), not its empty state.
- Stale comments fixed. Kept: FilterTag's pressed border and ExploreTag's aria-disabled
  cursor stay scoped CSS that deliberately outrank the badge utilities (commented).
- Not changed (Ben): tab hover on narrow desktop windows, the tap highlight preflight
  removes, Tailwind's stock palette still compiling, the matrix's lost print details.

Suggested order (from the audit below):

0. _Done 2026-12-14._ Tokens: collapse near-duplicate literals into the theme (light green tints ~19 → ~4,
   borders ~12 → ~3, one caution/amber set, radius scale 4/6/10/full, a z-index scale,
   one transition). Use tokens where a literal repeats one (`#fff` ×54, `#084d1a`, …).
   Fix the focus-ring inconsistency (base.css `a:focus-visible` outranks the later
   `:where()` ring).
1. _Done 2026-12-14_ (see PLAN.md phase 6 and `src/components/ui/`). Primitives: a `Button` with variants (solid, outline/tool, quiet, text/name link)
   replacing the ~12 rules that undo the global `button` look, and a `Badge` with tones
   (purpose, safety, type, ingredient pill, record flag; FilterTag / ExploreTag wrap it).
   tags.css, field-controls' tool-button, LabelAction, PrintViewButton, FiltersButton,
   ViewToggle, ClearButton, AppliedChips.
2. Fields and popups: FilterSelect, FilterMultiSelect, DownloadMenu, ProductPicker,
   SearchBox share one popup panel and option look.
3. Reading tabs: TabIntro for all five tabs, DocLayout, GuideContent, DataGrid,
   Abbreviations, Disclaimer, doc.css, `.panel` / `.notice` / `.empty`; new `Callout`,
   `FactList`, eyebrow label.
4. Cards and details: a shared card frame and name button for ProductCard and
   IngredientCard; DetailDialog, ProductDetail, IngredientDetail.
5. List views: ProductList, IngredientList, SortHeader, HeaderTip (keep list-table.css's
   structure).
6. Tab heads: ProductsTab, IngredientsTab, PinnedHead, ResultStatus, GroupHeading; replace
   `:global()` child overrides with props.
7. Matrix: MatrixTab, MatrixCellView, CompareBar.
8. App.svelte (header, hero, tabs): last, as the shared `AppHeader` candidate.
9. Turn on preflight (and maybe `@tailwindcss/forms`, as in the ROI app) once base.css has
   shrunk to what preflight doesn't cover.

### Notes from step 1

- tailwind-variants + tailwind-merge (`src/components/ui/variants.ts`): a component's look
  is one `tv()` call; a caller's `class` merges last, so overrides don't depend on CSS
  order. Worth sharing with the ROI app when the theme moves to a package.
- Hover rules say `not-disabled:hover:` (works on links too) and badges
  `not-aria-disabled:hover:` (ExploreTag with a count of 0 is aria-disabled).
- Scoped CSS can't reach into a child component, so a `Button` is placed with utilities on
  it (`class="mt-4 phone:w-full"`), or by a parent rule on `:global(*)` (TabIntro).
- Left for later steps: LabelAction (cards and details), the List and matrix name and
  sort buttons' CSS, the App tabs, ClearButton, the matrix column remove button, the
  `subtle` and `text` tag looks; font sizes (13px) everywhere.

## Audit (2026-12-14, before stage 1)

Summary of a read-only audit of the CSS (file:line references are to the pre-stage-1 tree).

- **Restated selectors:** 194 selectors are declared more than once in the same file (440
  extra declarations). `.tabs` 11× and `.hero h1` 9× in App.svelte, `.product-main` 9× in
  ProductCard, `.comparebar` 9× in CompareBar, `.matrix-scroll` 9× in MatrixTab, `.shell`
  8× and `.notice` 7× in base.css.
- **Literals:** 125 distinct hex values in use. `white` / `#fff` ~54 uses. Near-duplicate
  families: light green tints (19 values), borders (12), amber/caution (14), dark-green
  hovers (`#33593d`, `#326139`, `#173e25` ×2). Font sizes written two ways (13px and
  0.8125rem, 12px and 0.75rem). Radii: 11 values (6px ×22, 5px ×11, 10px ×11, 8px ×8 …).
  13 z-index values, each used once. 16 box-shadow literals. Three transition durations.
- **Repeated looks:** about 12 buttons undo the global `button` rule; 5 "name as button"
  variants; about 6 outlined tool buttons; popup panel and option copied in ProductPicker
  and DownloadMenu; badge copies (ExploreTag plain = purpose badge, the blue type tag
  twice, `.row-rup` = the warning badge); 4 soft inset boxes; 4 left-bar callouts; 7 card
  frames; 7 eyebrow labels; 5 label/value grids; 7 auto-fill card grids; 3 hand-rolled
  `sr-only` copies.
- **Inconsistencies:** 7 hover tints for comparable light buttons and 5 hover border
  colours. Card radius and border vary (10px with or without shadow, 6px, 8px). Same-level
  headings vary: the matrix title is 2.1rem against 2rem on the other tabs, card titles
  range from 1.5 to 1.75rem, and the dialog title is 23px in one rule and a clamp in
  another. Table header fills: 4 values.
- **Components to share:** TabIntro (only two of the five tabs use it), Button / ToolButton,
  Badge, PopupPanel + option, Callout, Card, FactList, Eyebrow.
- **Dead code:** PrintViewButton's default `export` class (both callers pass
  `guide-action`); IngredientCard's transition, which has no hover change to animate.
