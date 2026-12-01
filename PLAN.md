# Conversion plan

Goal: rebuild the legacy monolithic `legacy/static/index.html` (~125 KB, one inline script, ~60 functions) as a maintainable, tested Svelte app deployable to GitHub Pages, while keeping the automated EPA APPRIL pipeline.

## Phases

### 0. Setup — done

- [x] Fork to `bzbradford`, rename to `whats-on-your-seed-v2`, add `upstream` remote
- [x] Baseline: legacy test suite passes
- [x] Working docs: CLAUDE.md, HANDOFF.md, PLAN.md, `tmp/` session log
- [x] Default branch renamed `master` → `main` (workflow refs updated)

### 1. Scaffold

- [x] Replace the root `.gitignore` (stock Visual Studio template) with one for this stack
- [x] Svelte 5 + Vite + TS + Tailwind v4 at repo root (pnpm, eslint, prettier, svelte-check, simple-git-hooks), mirroring `../whats-on-your-seed`
- [x] Vitest + Playwright installed and running (catalog loader, view mode, smoke e2e)
- [x] `pnpm verify` = lint + check + unit tests + both builds
- [x] Two build modes: Pages (fetches `data/catalog.json`) and single-file (`vite-plugin-singlefile`, catalog inlined)
- [x] `?embed` view mode stub (hides title, fixed-height scroll)
- [x] GitHub Actions: CI on PR/push; Pages deploy from `main`; standalone published as `whats-on-your-seed-standalone.html`
- [x] First Pages deploy live at https://bzbradford.github.io/whats-on-your-seed-v2/
- [x] E2E test for the standalone file opened from `file://`

### 2. Pipeline

- [x] Move Python to `pipeline/` with `pyproject.toml` (uv, Python 3.12), unittest suite runs under pytest, ruff format + lint
- [x] Reference inputs moved `data/` → `pipeline/reference/`; output goes to committed `public/data/`; `scripts/sync-data.js` removed
- [x] Legacy app frozen under `legacy/` (with its own catalog snapshot) as the parity reference
- [x] `data-update.yml` (replaces `seed-database-update.yml`): refresh → pytest + `pnpm verify` + e2e → commit `public/data/` → dispatch Pages deploy (GITHUB_TOKEN pushes don't trigger workflows)
- [x] Update job redesign (2026-11-25), replacing the legacy daily, always-commit setup:
  - Weekly (Mondays 06:30 Central) plus a manual run with `force`
  - HEAD request first: EPA's ETag/Last-Modified/Content-Length are compared with `sync-status.json` `source_headers`; unchanged means no download (0.3 s vs ~90 s)
  - Writes and commits only when catalog content changes (or headers only, if EPA re-uploads an identical file). No timestamp-only commits; failures write nothing and fail the job
  - Removed the persistent SQLite store (`record_store.py`) and its 90-day Actions artifact. Git history of `public/data/` is the change log; previously published registrations still get out-of-scope status observations via the current catalog
- [x] CI runs the pipeline job (ruff + pytest) alongside the web build; deploy needs both
- [x] First manual `data-update` run succeeded on GitHub (run 45663835699): bot commit → dispatched deploy → live `sync-status.json` updated
- **Catalog split: deferred.** The 2.8 MB file is ~287 KB gzipped as served by Pages. Moving `target_pests_raw` (used only by the comparison matrix) to a lazy file would cut that to ~126 KB, but adds lazy-loading to compare, CSV export and the standalone build. Revisit after parity if load time matters.

### 3. Port the UI with exact visual parity — done (merged to `main` in PR #1, 2026-11-25)

The legacy look and behaviour are the target: replicate first, iterate after.

**Reference changed (3b).** The first port (`phase-3-ui`) targeted upstream's streamlined master UI. The user's chosen look is the earlier **Oct 19 version** (upstream `435c0bf`): cream hero, five tabs, sidebar filters, card layout, inline SVG icons, Roboto Condensed headings. `legacy/static/` now holds that version (`legacy/REFERENCE.md`); the master-era page is `git show 9b45623:legacy/static/index.html`. Branch `phase-3b-ui` re-ports onto it, reusing the `src/lib/` logic and tests.

- [x] Oct 19 `<style>` lifted verbatim into `src/styles/legacy.css`; its `@font-face` line moved to `src/styles/fonts.css` so Vite can resolve the font. DOM, ids and classes follow Oct 19. Tailwind without preflight.
- [x] Assets: CPN logo and Roboto Condensed (`src/assets`, OFL licence alongside; bundled on Pages, inlined in the standalone file); fact sheet from `public/assets` (inlined in the standalone). The hero art `seed-botanical.webp` is **not** shipped (user decision); the treated-corn photo is no longer used.
- [x] Visual parity vs the Oct 19 reference (`tests/e2e/parity.spec.ts`, now retired): both apps get `public/data/*.json` and a frozen clock; pixelmatch, budget 25 px. Desktop 1280×900 and mobile 390×844: products initial, search, filters (drawer open on mobile, record filters open), product dialog, compare bar, matrix with 2 products, ingredient guide, treatment guide, Sources & updates; desktop only: catalog unavailable, no results, ingredient dialog, empty matrix, ingredient search. **All 23 at 0 differing pixels.** What's hidden or masked is listed in the spec header and below.
- [x] Behaviour tests (`tests/e2e/app.spec.ts`) follow the Oct 19 `ui_test.cjs` (hero shortcuts focus the searches, five tabs, guide links, mobile drawer) plus the later checks; `standalone.spec.ts` covers the file:// build; unit tests (`tests/unit/`) carry the legacy logic tests.
- [x] Full TypeScript types for catalog, sync-status and update-history, checked against `public/data` and the pipeline fixture.
- [x] Standalone polls `https://bzbradford.github.io/whats-on-your-seed-v2/data/` every 5 min with offline fallback (master-era behaviour, brought forward; Oct 19's standalone was a fixed snapshot). The Pages build polls its own `data/`.

**User decisions on top of the Oct 19 reference** (hidden in the reference or masked in parity):

1. No hero art (`img.hero-art`). The CSS is verbatim, so the hero grid keeps its (now empty) second column on desktop and the mobile `h1` keeps `max-width:66%`; nothing was restyled to "close up" the space. Hidden in the reference for parity.
2. No state registration UI: the state filter (`#state`, `#state-status`, `#state-help`), the matrix's state selector and its four state rows, the dialog's state panel, and the "State registration & availability coverage" panel are left out (hidden/removed in the reference for parity). Consequences: the matrix's last row group is titled "Sources & provenance" (master-era name) instead of "State evidence & provenance" (masked); the no-results note no longer points at the state filter (master-era sentence; hidden in parity); CSV exports have no state columns. The filter group keeps Oct 19's "Crop & location" legend. See "Future: state registration" below.
3. Brought forward from the master-era UI, placed in the Oct 19 layout:
   - **Sources & updates tab:** a new first panel "About this tool and how to use it" (what it is, how it works, how to use it; the steps are reworded for the Oct 19 tabs and controls); "Data currency & update history" replaces "Automatic source checks" and carries the "Dates and updates" text; "How to cite this version" is the last panel (cites this fork). All hidden in parity.
   - **Footer:** the master-era wording ("Educational reference only…") and the draft disclaimer (`#tool-disclaimer`) replace the Oct 19 footer text (newer wording wins; hidden in parity).
   - **Data currency:** the hero line `#hero-mode` reads "EPA data as of …" (Oct 19: "EPA workbook created …"; masked); the notice keeps Oct 19's "EPA workbook loaded" form but says "Catalog last changed …" instead of "Last official workbook retrieval …", and uses master-era warnings (offline snapshot, published updates unavailable, EPA update failed) instead of Oct 19's "Update failed" (hidden in parity). No last-check time, no 48-hour warning.
   - **Schedule wording:** weekly, Mondays 6:30 a.m. (Oct 19 said daily 6:37) in the currency and "Automatic EPA updates" panels; the latter uses the master-era text about online refresh (hidden in parity). "Source dates & connections": "Latest official retrieval" → "Catalog last changed", "Automatic updates" uses master-era wording (both masked).
   - **Label-link identity guards:** same `labelAccess()` in both versions; label-links CSV keeps the master-era "Data-use notice" column.
   - **Standalone online refresh** with offline fallback, validated catalogs (Oct 19's hosted poll didn't validate).
   - Catalog-unavailable messages use the master-era wording ("…will retry automatically"; "Connect and validate the EPA source…"); masked/hidden in parity.
4. Roboto Condensed is used (Oct 19 really loads it) and bundled.

**Other deviations:** fetches revalidate (`no-cache`) instead of `no-store`; the standalone also embeds `sync-status.json` and `update-history.json`; legacy `catalog.mode === 'preview'` branches not ported. Not brought forward (not in the list; decide later): the master-era abbreviations guide, the "Print this view" / "Print guides & sources" buttons (browser print still works; matrix and dialog print are kept), and the treated-corn photo.

**Oct 19 behaviour replicated but worth revisiting:**

- At 390 px the Treatment guide page scrolls sideways (the page is 727 px wide in both apps): a guide table escapes its scroll wrapper.
- The hero lists "EPA · Greenbook · CDMS", but Greenbook and CDMS are saved references only (no feeds).
- Escape closes the filter panel only at mobile widths (by design in Oct 19, where it's a drawer).
- The product dialog's safety panel links `safety.label_url` as "Exact registration match" without `labelAccess()`'s identity guards (no distributor has one today).
- Export toasts say "1 products exported…"; the restricted-use chip shows the raw value ("Restricted-use flag: unknown"); search and dates aren't in the applied-filter chips.
- Before the catalog loads, the pager and export buttons are visible and enabled.
- "Needs review / missing fields" matches every non-`verified` record, including base-linked distributor records.
- The hosted page re-downloads the catalog every five minutes (now revalidated); polling `sync-status.json` first would avoid most of it.
- The CPN logo link opens in the same tab (hidden in `?embed`).

**Parity tests retired (user sign-off, 2026-11-25).** The Oct 19 look was matched at 0 differing pixels in 23 states, then `parity.spec.ts`, its helpers, `pixelmatch`/`pngjs` and the legacy `webServer` were removed. That also keeps screenshot comparisons out of the weekly data job, which runs `pnpm test:e2e`. The deviations below are history: from here on the design may change.

**Future: state registration** (separate project; data first, then UI). The user wants a "pick your state, show products registered there" selector. Findings: there is no national bulk source of state pesticide registrations. NPIRS (Purdue) has state registration data, but it's search-based, with paid subscriptions that universities can get. Kelly Registration Systems covers about 39 states, search only. Some states offer bulk downloads, e.g. New York (NYSPAD) and California DPR. A data-sourcing decision must come before any UI. The Oct 19 state UI was not ported: its data was 3 products of CDMS search snippets with zero state-agency records, and the pipeline no longer produces it. The filter model (`src/lib/filters.ts` `Filters` / `matchesFilters`, `appliedFilters`) and the matrix rows (`src/lib/matrix.ts`) are where a state filter and state rows would plug in.

Port order: catalog load → shell/header/tabs → product list/search/filters/pager → product detail dialog → comparison matrix → ingredient guide → guides & sources → exports/print → sync/update status. Feature checklist below.

### 3c. Post-parity fixes — done (merged in PR #1)

After sign-off, parity was retired and these landed one commit each, with tests:

- [x] Screenshot parity tests removed (spec, helpers, `pixelmatch`/`pngjs`, legacy `webServer`). The weekly data job's `pnpm test:e2e` is behaviour-only.
- [x] Hero uses the full width without the art (scoped style in `App.svelte`): single grid column, heading uncapped (also on mobile, where Oct 19 capped it at 66%), paragraph measure 740px (the legacy base hero cap). e2e checks widths at 1280 and 390 px.
- [x] Brought forward: the abbreviations guide (23 terms) as a panel in the **Treatment guide**, before References; **Print this view** buttons in the products toolbar and the Ingredient guide, Treatment guide and Sources & updates headers. Oct 19's print CSS hid the workspace, grids and footer; scoped print rules now show the current view and the disclaimer (opened while printing). A print icon was added to the sprite.
- [x] Oct 19 oddities fixed:
  - Treatment guide no longer scrolls sideways on phones (`1fr` grid tracks → `minmax(0, 1fr)`); e2e: no tab overflows at 390 or 320 px.
  - Safety panel's workbook label link uses the label buttons' identity guards (`workbookLabelFile()` in `labels.ts`); no link or "Exact registration match" claim otherwise. (Label URL logic unchanged pending the separate investigation into EPA PDFs that are letters rather than labels.)
  - Hero source line: "EPA APPRIL data · saved Greenbook & CDMS references".
  - Plurals everywhere (`count()` in `format.ts`): export toasts, coverage text, matrix matches, notice, source panels.
  - Restricted-use chip uses the option labels (Yes / No / Not supplied).
  - Applied-filter summary includes the search and a non-default status-date range; every chip is a button that removes its filter.
  - Before the catalog loads: pager hidden, export buttons disabled.
  - Polling fetches `sync-status.json` (+ history) and re-downloads `catalog.json` only when the publication changed (`publicationChanged()` in `sync.ts`). Also fixed: an invalid status file was thrown rather than treated as a failed check.
  - CPN logo link opens in a new tab (`rel="noopener noreferrer"`).
- **Changed (user decision, 2026-11-30): the "Needs review / missing fields" filter is now "Missing ingredients or percentages"** and matches only `missing` or `partial` records (3 today). Legacy also matched the ~185 base-linked distributor records, which have complete ingredients from their base registration and keep their own "Related base formulation" option. The pipeline sets `ingredient_quality` in `appril_workbook.py`.

### 4a. Layout and density (agreed 2026-11-25; build agent on branch `layout-density`)

Goal: make the products view scannable and the page less tall, keep the Oct 19 character, and introduce Bits UI where it improves controls. Now that parity is retired, styling changes go in scoped component styles on top of `legacy.css`.

1. [x] **Card / List view pill.** A segmented pill toggle (Bits UI `ToggleGroup`) switches between:
   - **List:** dense rows with sortable column headers in a sticky header row. Columns: product (name; registrant · EPA no.), active ingredients with %, purpose badges, signal word / RUP, FRAC/IRAC codes when assigned, crops (short), and label + compare actions. Clicking a row opens the existing detail dialog. On phones, rows stack compactly.
   - **Card:** the friendlier view, slimmed down.

   Both must show the most relevant facts per product. Remember the choice (localStorage in try/catch; the URL comes with 4b, now done).

   Done: `ViewToggle` (Bits `ToggleGroup`, radios), `ProductList` (table with sticky headers; Product, Active ingredient, Purpose and Signal word sort both ways with `aria-sort`; the name button is the keyboard path to the dialog, a click elsewhere on the row is a mouse shortcut; phones get compact stacked rows and sort with the Sort menu). Rows list up to four ingredients (longer Bt stacks show three and "+N more"), crop families (exact sites in the tooltip and dialog), FRAC/IRAC when assigned, the label link and supplemental labeling, and Compare. Preference in `src/lib/preferences.ts` (`cpn-seed-view`). Sort keys gained reverse orders, registrant and signal severity (`SORTS` in `filters.ts`).

2. [x] **Cut per-product boilerplate:**
   - the label-PDF explanation appears once, in the help text above the results
   - FRAC/IRAC lines only when assigned
   - the "N ingredients without a reviewed assignment" coverage line moves to the dialog
   - the quality / status-date footer line is condensed

   Done: one label explanation above the results (`#label-help`, covering the EPA-accepted PDF, the lookup, distributors and supplemental labeling); the per-product note stays in the dialog's label panel. Cards show FRAC/IRAC only when assigned, no coverage line, "quality · Status date" footer, tighter spacing (scoped styles in `ProductCard`).

3. [x] **Sticky filter sidebar** on desktop (sticky, internal scroll if taller than the viewport). On phones, the "Show filters" button is pinned to the bottom of the screen. Done (scoped styles in `ProductsTab`): the sidebar keeps clear of the compare tray; the pinned button sits above it.
4. [x] **Hero:**
   - the title "What's on your seed?" on one line, with the hero shortened
   - remove the 01/02/03 step strip (it duplicates the tabs)
   - in `?embed`, the hero becomes a slim banner
   - on phones, the tab bar becomes a single sideways-scrolling row

   Done (scoped styles in `App.svelte`): one-line title, less hero padding, strip removed, `?embed` banner with the title and data line, sideways-scrolling tab row on phones (the active tab is scrolled into view).

5. [x] **"EPA workbook loaded" notice → info, not a warning.** A short line by the result count ("880 products · EPA data as of …"), full details in the footer and the Sources tab. The "N records lack ingredients" warning becomes a flag on those records. Done: `#notice` only carries loading, failures and warnings (otherwise an empty, visually collapsed live region); "· EPA data as of …" sits by the count; the full "EPA workbook loaded" details are the first footer paragraph (`#catalog-details`), and the Sources tab keeps its dates panel; `RecordFlag` marks records without ingredients in both views.
6. [x] **Bits UI** (`bits-ui`, as in the v1 project) where it fits: `Select` for sort and the single-choice filters, `ToggleGroup` for the view pill, `Accordion`/`Collapsible` for the filter groups, possibly a `Combobox`/`Popover` multi-select for crop sites, `Tooltip` for terse labels. Keep native elements where they work better (e.g. print). Keyboard and screen-reader behaviour must stay at least as good. The standalone single file must stay self-contained.

   Done: `FilterSelect` (Bits `Select`) for sort and the eight single-choice filters ("All …" maps to an internal sentinel because Bits treats `''` as no selection); Bits `Accordion` for the three collapsible filter groups; `HeaderTip` (Bits `Tooltip`) on the List's Signal / RUP and FRAC / IRAC headers. Kept native: the crop-site checkbox list (14 options; a checkbox group is already the clearest multi-select), date inputs (native pickers), print, the compare checkboxes, the dialog (native `<dialog>`). e2e covers the accordion keys, select keyboard use (open, End, Enter, Escape, focus return) and tooltips on focus.

7. [x] **Before/after screenshots** at 1440 and 390 px for the user's review, plus updated e2e coverage for both views.

   Done: screenshots in the session scratchpad (`layout-review/before-*.png` from `main`, `after-*.png`), at 1440 and 390 px: products top, products scrolled (both views), a product dialog, `?embed`. Page height for 25 results (current catalog): 1440 px cards 14,597 → 11,372, list 4,253; 390 px cards 23,268 → 16,860, list 9,292. e2e covers both views (pill, rows, sorting, sticky headers, phone stacking, flags).

### 4a follow-up (user review, 2026-11-25; branch `layout-density`)

1. [x] Products column order: heading and intro, the label explanation, the search directly above the results, then one results toolbar row (count · "EPA data as of …" · Cards/List pill · Sort · Download menu), then the results.
2. [x] The label explanation becomes a collapsed "About label links" disclosure under the intro (closed by default at all widths, open in print). A native `<details>`: "Print this view" opens it; a browser print of a closed disclosure leaves it closed (Chrome can't show closed `<details>` content from CSS).
3. [x] Export and print become one compact "Download ▾" menu (Bits `DropdownMenu`) in the toolbar row. Items keep the old ids (`#export`, `#export-labels`, `#print-results`), toasts and the disabled-before-load state. The Ingredient guide, Treatment guide and Sources tabs keep their single small "Print this view" button (a one-item menu would only add a click).
4. [x] Sticky stack instead of an inner scroll panel: the tab bar pins as a thinner header once scrolled past; the search and toolbar row pin under it on desktop (one compact row while pinned); the filter sidebar sits below both; on phones only the tab bar pins. Pinned: 109 px at 1440 (tab bar 51 + head 58), 51 px at 390. Focus, anchors and scrollIntoView land below via `scroll-padding-top`. `src/lib/sticky.ts`: pin state from zero-height sentinels (so shrinking can't unpin), heights published as `--tabs-h`/`--head-h` only while pinned (stable offsets), and `flowKeeper` adds the lost height back as margin so the page height never changes (no pin/unpin loops at the end of short pages). `?embed`: the same sticky stack inside the iframe's scroller; no separate inner results panel (optional, not needed).
5. [x] Card view caps ingredients like the List (first three + "N more"; all in the dialog). Shared rule `shownIngredientCount()` (all up to four, otherwise three); on cards "+N more" is a button that opens the dialog.
6. [x] List view: the Purpose column wraps at slashes or spaces, never mid-word (`overflow-wrap: normal` on the column, `<wbr>` after "/"; e2e checks every line break).
7. [x] Review screenshots (`after2-*.png`) and e2e checks for the pinned header (desktop) and tab-bar-only pinning (390 px). Page height for 25 results: 1440 px cards 10,918 (was 11,372 after 4a; 14,597 before), list 4,123; 390 px cards 15,752, list 9,020. Pinned: 109 px at 1440, 51 px at 390.

### 4b. Shareable state and filtering (next batch)

- [x] Search, filters, sort, view mode and tab in the URL (shareable links, back button, pre-filtered embeds such as `?embed&crop=soybeans`)

  Done: `src/lib/url-state.ts` (parameter list in its header comment: `tab`, `q`, `crop`, `purpose`, `technology`, `manufacturer`, `quality`, `frac`, `irac`, `signal`, `rup`, `from`, `to`, `sort`, `view`, `page`, `product`, `ingredient`, `compare`), also the page, the open dialog and the matrix comparison. Only non-default values are written; products values only on the products tab, `compare` only on the matrix tab; unknown values are dropped and the link tidied; foreign params (`embed`) kept verbatim. Tab switches and opening a dialog push a history entry, everything else replaces (search after a 400 ms pause); closing a dialog from the page steps back over its entry; `?embed` never pushes. A link's view and comparison win over the saved ones without overwriting them (the comparison is saved once the viewer changes it).

- [x] Counts next to filter options (e.g. "Soybeans (412)"): `facetCounts()` in `filters.ts`; each option counts with the other filters applied and its own choice ignored (sites: adding that site). Shown in the select lists (not the trigger) and beside the crop checkboxes; part of each option's accessible name.
- [x] Clicking an ingredient filters products to it: an `ingredient` filter (chip "Ingredient: …", URL `ai=`). The ingredient dialog's "Show these N in Explore products" and the Ingredient guide's "N products" buttons clear the other filters and apply it (`showIngredientProducts`); from a dialog it replaces the dialog's history entry, so Back returns to where the dialog was opened. Ingredient pills still open the ingredient dialog.

### 4c. Filter controls (2026-11-30, branch `multi-filters`)

- [x] **Popup lists no longer scroll the page.** Wheel/touch scrolling past the end of a filter, Sort or Download list carried on into the page, and the list jumped with the sticky header it hangs from. Lists are scroll-locked (Bits `preventScroll`) and their scroller has `overscroll-behavior: contain`. e2e: "scrolling a popup list never scrolls the page behind it".
- [x] **FRAC/IRAC codes sort naturally** (`compareMoaCodes` in `product-facts.ts`): numeric codes by number then suffix (1, 1A, 2, 4A, 11, 28), then letter-prefixed groups by prefix and number (BM02, M01, P07, U12). Used by the filter options and every per-product list.
- [x] **Every list filter is a multi-select** (crop/EPA site, purpose, technology, FRAC, IRAC, signal word, restricted-use flag, registrant, ingredient data): `Filters` fields are `string[]`; any of a filter's values matches, every filter with values must match. One chip per value. `facetCounts` counts each option with the other filters applied and its own ignored. URL: comma lists (`purpose=fungicide,insecticide`), repeated parameters and the old single-value links still read; verbatim values with commas are read as the longest run of comma pieces naming an option. `carryOver` drops values (and sites) a refreshed catalog no longer has. The single `ingredient` filter, search and dates are unchanged.
- [x] **`FilterMultiSelect`** replaces the single-choice selects and the inline crop `<details>`: a field-style button summarising the choice ("All purposes", "Fungicide, Insecticide", "3 selected") opens a Bits `Popover` overlay with a type-to-filter box and a multi-select listbox with counts. Keyboard: Enter/Space/↓/↑ open; focus stays in the box (combobox + `aria-activedescendant`); arrows, PageUp/PageDown (Home/End while empty) move; Enter toggles, Space toggles until something is typed (or after arrowing); Escape closes and returns focus; Tab closes and moves on. Logic in `src/lib/multi-select.ts`. Sort stays a single `FilterSelect`.
- [x] **Clickable tags** (`FilterTag`): purpose badges, signal word, restricted use, registrant, FRAC/IRAC codes and crop sites on cards; the same in List rows (crop families stand for all their sites). Toggle buttons with `aria-pressed`, name "Filter by …" in both states (APG: a toggle's name doesn't change; the tooltip says "Remove the … filter"). The dialog's tags stay static.
- Fixed: at the bottom of a short result page the pinned search row could flip between pinned and unpinned. Cause: the unpinned head (block) let its last child's 16 px bottom margin escape, the pinned head (flex) didn't, so `flowKeeper` under-compensated. The head is now `display: flow-root`; e2e checks the page height stays put.

### 4d. Sidebar and dialog cleanup (user review, 2026-11-30)

- [x] Sidebar: the "Refine your search · Reset" row stays put; the filters scroll beneath it (desktop). No group headings, fieldsets or accordions: one flat list, most used first (crop, purpose, FRAC, IRAC, company, technology, signal word, restricted use, ingredient data, then the EPA status-date range as a compact From/To pair). The "Status group" field (always "Active Products") is gone.
- [x] Filter list search box: focus ring drawn inside the box (the global ring spilled past the overlay edge).
- [x] Ingredient dialog: "Show all N in Explore products →" is the one solid button, beside the "Listed in N catalog products" heading; products are a list of links with registrant · EPA number; the quality note appears only for records that aren't a verified EPA row. The "Product facts, not efficacy rankings." footer note is gone.
- [x] Filter review (user decision): added **Active ingredient** (multi-select; `ingredient: string[]`, URL `ai=` comma list, names merged by reference key via `ingredientDisplay()`) and **Hide distributor products** (checkbox; EPA `DP` records, 187 today; URL `distributors=hide`; count via `distributorCount()`). Removed from the sidebar: **Ingredient data** (records with gaps stay flagged on their cards) and the **status-date range**. Both still work from old links and show as removable chips (an invalid range from a link now keeps its chip, the only way to clear it besides Reset).
- [x] Each changed filter has a × (between its text and chevron) that clears just that filter and returns focus to it ("Clear Purpose filter"). The crop filter is labelled "Crop" with "All crops", like the others (its options are still the EPA site names).
- [x] "About label links" moved from a disclosure above the results to the footer, under its own heading; the draft disclaimer is no longer a disclosure either (heading "Draft disclaimer & limitation of liability", `#tool-disclaimer`). Print this view no longer needs to open them.
- [x] Footer: a full-width cream band below `<main>` (like the hero above), with a top rule; "About this data" and "About label links" side by side, the draft disclaimer below in two columns on wide screens. Printing a dialog leaves it out.
- [x] Applied-filter chips live in the search/toolbar head, so they stay in view while it is pinned (hidden when there are none).
- [x] Changed filters stand out: a multi-select with choices, and the distributor checkbox when on, get a light green fill, green border and a green left edge.

### 4e. Ingredient guide (2026-11-30, branch `tab-ingredients`)

User: "The Ingredients tab doesn't let you click on or filter by MOA group or ingredient type." The guide now has Explore's controls.

- [x] **Layout: a compact filter bar, not a sidebar.** Seven filters over ~190 ingredients don't need a sidebar's height, and the 3-column card grid keeps the full width. One head: search · count · Cards/List · Sort · Download, then the filter bar (one row at 1280+, wrapping narrower), then the chips with Reset. Desktop: the head pins under the tab bar (labels read out only, ~106 px). Phones: only the tab bar pins; the filters fold behind a "Show filters (N on)" button (two columns when shown).
- [x] **Filters** (`FilterMultiSelect`, ingredient counts with the other filters applied): Purpose, FRAC group and IRAC group (options name their chemical group, "3 · DMI fungicides"), Chemical group (the reviewed classification, summarised by its part before ";"), Crop and Technology (from the EPA products listing the ingredient; both together need one product matching both), Classification (reviewed / awaiting review). Active look, ×, chips, Reset as on Explore.
- [x] **Clickable tags**: the card's group chip (FRAC/IRAC code; "Not classified" filters to awaiting review), purpose badge and classification; the same in List cells (`FilterTag` with `pressed`/`ontoggle`).
- [x] **Sorting** (name, product count, purpose, FRAC/IRAC group order, chemical group; each both ways; unclassified last) and a **List view** (ingredient, purpose, FRAC/IRAC, chemical group / mode of action, products; sortable headers with `aria-sort`; sticky headers under the pinned head; phones stack rows). The view is remembered separately (`cpn-seed-ingredient-view`).
- [x] **Product counts** stay the way to Explore; with a crop or technology filter they count (and pass on) just those products ("Product counts are for the chosen crops and technologies.").
- [x] **Download**: ingredient list CSV (`ingredientCsv`, injection-safe via `toCsv`) and Print this view.
- [x] **URL**: `ing-q`, `ing-purpose`, `ing-frac`, `ing-irac`, `ing-chem`, `ing-crop`, `ing-tech`, `ing-review`, `ing-sort`, `ing-view`, on the ingredients tab only (`url-state.ts` header). `ingredient=` and Explore's parameters are unchanged.
- [x] **`--head-h` ownership** (`sticky.ts`): the head that last published it owns it; a hidden head can't reset the visible tab's value. e2e switches tabs while scrolled and resizes.
- Logic: `src/lib/ingredients.ts`; components `IngredientsTab`, `IngredientCard`, `IngredientList`. Tests: `tests/unit/ingredients.test.ts`, `tests/e2e/ingredients.spec.ts`, a11y states in `a11y.spec.ts`.

### 4f. Comparison matrix (2026-11-30, branch `tab-matrix`)

Brought to the Explore tab's standard of controls and feel.

- [x] **Product picker** (`ProductPicker.svelte`): one search box listing matching products as you type (name, company · EPA number, ingredients; distributor records marked). Ranking `pickerMatches` (`compare.ts`): exact EPA number, names starting with the text, names containing it, then ingredient/company/alternate-name matches. WAI-ARIA combobox on the filter lists' keyboard model (`moveIndex`): ↓/↑/PageDown/PageUp move (and open), Enter adds and clears the box for the next product, Escape closes then clears, Tab moves on; a click adds. Replaces search + select + Add.
- [x] **Toolbar row** as in Explore: "N of 4 products selected", a Download menu (`MatrixDownloadMenu.svelte`: comparison CSV `#matrix-export`, Print / Save PDF `#matrix-print`) and Clear all. The four "Formulation N" slots are gone; the counts say "products", as elsewhere.
- [x] **Column headers**: product name (opens its dialog), company · EPA number, remove × (focus moves to the next column's ×, or the picker). On desktop they pin under the tab bar: natively sticky while the table fits its box; while it scrolls sideways (four products below ~1100 px) the box is the cells' sticky container, so the header is moved by script (`--matrix-head-y`). Phones pin only the tab bar. No inner vertical scroll panel (the legacy 75vh box); focus in the table lands below the pinned header (`scroll-margin-top`). The table region is a tab stop, with its scroll hint, only when it scrolls sideways.
- [x] **Tags** (`ExploreTag.svelte`, `CellView` kinds `tags` / `ingredients` / `muted` in `matrix.ts`): purpose badges, FRAC/IRAC codes, crop sites, company, signal word and restricted-use flag open Explore with just that filter (`app.showProducts`); ingredients are pills that open the ingredient dialog. CSV text unchanged (checked byte for byte over the fixture catalog).
- [x] **Less repetition**: without a usable reviewed label extract, the five spec rows and the crop-specific targets say "Not summarized here; consult the full product label." on screen; the reason is said once in "Label extract coverage" (and stays in every CSV cell). Reviewed text that already starts with its crop isn't prefixed twice. Row-group headings are a quiet band. The comparison notes are a list (`MATRIX_NOTES`), shown with the table.
- [x] **Empty state**: how to add products (search, or Compare in Explore), the four most common reviewed active ingredients as starting searches (`commonIngredients`), and Explore products.
- [x] Print keeps names and tags (the legacy print CSS hides every button in `#matrix-body`); e2e and axe cover 0, 2 (also 390 px) and 4 products, the picker list and the Download menu.

### 4g. Treatment guide and Sources (2026-11-30, branch `tab-guides`)

Bring Explore's design to the two reading tabs. Text, disclaimers and provenance are unchanged; they are reorganised into linkable sections.

- [x] **Layout** (`DocLayout.svelte`): an "On this page" contents column beside the sections, sticky under the tab bar on screens 960 px and wider (below `var(--tabs-h) + var(--head-h)`), a compact wrapped list above the sections on narrower ones; the section being read is marked (`aria-current="location"`, `activeSection()` in `src/lib/doc-sections.ts`). Hidden in print.
- [x] **Section links**: plain fragments, no new query params (`GUIDE_SECTIONS` / `SOURCES_SECTIONS`: `#guide-types`, `#guide-frac`, `#guide-signals`, `#guide-bmps`, `#guide-terms`, `#guide-references`; `#sources-summary` … `#sources-cite`). A fragment alone opens its tab (`./#sources-cite`); `?tab=guide#guide-bmps` scrolls once the catalog is in; leaving the tab drops its fragment so a reload opens the tab showing.
- [x] **Header** (`TabIntro.svelte`): Explore's `section-intro` title and intro with the tab's actions (fact sheet, Print this view) to the right; full-width buttons on phones.
- [x] **Links into Explore** (`ExploreTag.svelte`, logic in `src/lib/guide.ts`): tags in Explore's badge styles that open Explore with just that filter (`app.showProducts`) and show the count it will have ("FRAC 4 · 52"). Treatment types → EPA purpose (fungicide, insecticide, nematicide) or the microbial and biochemical pesticide types (biologicals; inoculants have no EPA category); a new table of the catalog's FRAC and IRAC groups with their reviewed classification; signal words and the restricted-use flag; glossary terms naming a FRAC group (DMI, MBC, QoI, SDHI, derived from the reference classification) and RUP; on Sources the 14 sites, signal-word counts and EPA pesticide types.
- [x] **Treatment guide**: treatment types as cards (purpose / what to compare / limits, sources, Explore tags); the signal-word table stacks into cards on phones; BMPs as numbered cards; the "How to read product warnings" notes sit with the signal-word table; references list each source's short id (as cited in the sections; the id links' tooltips give the title).
- [x] **Abbreviations & terms**: data in `src/lib/glossary.ts` (legacy wording) with a filter box (every word must start a word of the term, name or explanation); the count is announced; "Clear filter" when nothing matches.
- [x] **Sources & updates**: "At a glance" tiles first (EPA data as of, catalog last changed with the last publication message, products, weekly EPA checks; `currencySummary()` in `currency.ts`), quick links, then the existing panels as sections. Site counts are a table whose site names open Explore. **Copy citation** (`src/lib/clipboard.ts`): Clipboard API, then the copy command (works in many cross-origin iframes that block the API), else the citation is selected and the toast says to press Ctrl+C.
- [x] Tests: `tests/unit/guide.test.ts`; `tests/e2e/guides.spec.ts` (contents and fragments, Explore counts, glossary filter, copy and blocked copy, 390 px overflow); axe scans of the filtered glossary and Sources at 390 px, and keyboard use of the contents and tags (`a11y.spec.ts`).
- Open: should "Print this view" print the whole glossary when it is filtered (it prints what is shown)? The FRAC/IRAC tables duplicate some of the Ingredient guide; keep both?

### 4h. Ingredient data and cards (2026-11-30, branch `ingredient-data`)

Findings: 174 of the 187 distributor (DP) records are Bt-corn seed that EPA types "Biochemical" while their base registration is a plant-incorporated protectant; the guide's Technology filter took an ingredient's type from its products, so combination products misled (Bacillus firmus under "Conventional Chemical"); ~30 Bt trait names run to 100–200 characters; the reference had combined purposes ("Fungicide / nematicide"); every card repeated the templated explanation.

- [x] **Distributor types** (pipeline, `appril_workbook.inherit_base_types`): a DP record takes its base registration's `pesticide_type` when the base is a published product; EPA's value stays in `pesticide_type_raw` (only on records that differ) and the notes say so; audit `inherited_pesticide_types`. Explore's Technology counts: Biochemical 254 → 82, Plant-Incorp. Protectant 85 → 259, Microbial 72 → 70 (Conventional 462, Antimicrobial 7 unchanged). The product dialog shows "Technology (EPA pesticide type)" and, where it differs, "EPA lists the type as …"; the results CSV has "Technology type as in EPA workbook". Publication reason `derived_fields` (outcome `reference_updated`): product changes confined to derived fields whose EPA values (`*_raw`) are unchanged.
- [x] **Ingredient type** (pipeline, `pipeline/ingredient_types.py` + `reference/ingredient-types.json`): Plant-incorporated protectant (trait protein or RNA), Microbial (genus list, strain), Biochemical (plant hormones and signals, extracts, chitosan, harpin, peptides, phosphites …), else Conventional chemical; 9 reviewed overrides with reasons (natamycin, methyl anthranilate, pyroglutamic acid, monobasic potassium phosphate, PDHP 25279 → Biochemical; copper sulfate pentahydrate, hydrogen peroxide, peracetic acid, sodium hypochlorite → Conventional chemical). Published as `ingredient_types` (normalised EPA name → `{type, basis}`) for every ingredient a product names: 83 conventional, 24 biochemical, 42 microbial, 38 PIP; none unclassified. Tests run the rules over every name in the published catalog and the fixture and check agreement with EPA's type of single-ingredient Section 3 products. Older catalogs (the fixture): the frontend infers the type most of an ingredient's Section 3 products have.
- [x] **Short names** (`src/lib/ingredient-names.ts`): "Bt Cry1Ab (PV-ZMBK07)", "Bt Cry34Ab1/Cry35Ab1 (PHP27118)", "DvSnf7 dsRNA (MON 87411)", "Bacillus amyloliquefaciens MBI 600"; protein, then the construct, event or crop that tells same-protein traits apart. Used on Explore cards and List rows, matrix pills and picker, the Active ingredient filter (labels, chips, order) and the Ingredient guide; the full EPA name stays the key (`data-ingredient`, URL, CSV), the pill tooltip, the product dialog and the ingredient dialog ("EPA name: …"); searches match both. Tests: every ingredient of both catalogs gets a distinct short name ≤ 60 characters.
- [x] **Purposes as a list** (`reference/ingredients.json` `purposes`): fluopyram Fungicide + Nematicide, abamectin Insecticide + Nematicide. Published entries keep `purpose` (joined with " / ") for older app copies; the frontend reads `ingredientPurposes()` (splits the old string for the fixture). One purpose tag each; the purpose filter matches any.
- [x] **Cards**: short name (opens the dialog); "Purpose:" tags; "MOA:" FRAC / IRAC tag with its group ("FRAC 7 · SDHI"); "Type:" tag; the chemical group / mode of action line; "In N products · Show in Explore →". The templated explanation is in the dialog only; the intro says groups aren't efficacy ratings. The List view has a Type column.
- [x] **Type filter** replaces Technology on the guide (ingredient-level; product counts are narrowed by crop only). URL `ing-type`; old `ing-tech` links read as the matching type (Antimicrobial → Conventional chemical) and are rewritten.
- [x] **Group by** (None, Purpose, Type, MOA group, Chemical group) next to Sort, URL `ing-group`, kept by Reset: headed sections with counts (h3 in a labelled `section`; card names drop to h4/h5), sort within sections, fixed section order; an ingredient with two purposes is listed under both; plant-incorporated protectants sub-grouped by trait protein. The List gets a heading row (h3/h4 in a full-width cell) per section.
- Open: are the 9 overrides right (especially copper sulfate pentahydrate, and EPA's "Antimicrobial" disinfectants as conventional chemicals)? Should trait sub-groups stay in the Cards view (many one-card rows) or only in the List? Should "Group by Purpose" list two-purpose ingredients twice?

### 4i. Grouping and controls (2026-11-30, branch `group-and-controls`)

- [x] **MOA labels from one source** (`moaLabel()` in `product-facts.ts`): "4A · Neonicotinoids", "3 · DMI" (the reviewed chemical group without a trailing "fungicides"/"insecticides"; several names joined with " / "). Used by both tabs' FRAC/IRAC option lists (typing "neonic" finds 4A), the guide's MOA tags and both tabs' MOA group headings ("FRAC 3 · DMI"). Codes stay the filter and URL values; chips stay short ("FRAC 3"), as do the closed fields' summaries. The Treatment guide's FRAC/IRAC tables keep their tag ("FRAC 3") and full "Group and target" column, which already says more.
- [x] **Sort and Group by labels above their controls** (both tabs, `FilterSelect`): the combobox is named by label + value (`aria-labelledby`); clicking the label focuses and opens it (Bits opens on pointer-down, so the label's click never reached it). Pinned heads read the labels out only.
- [x] **Ingredient guide: Filters button.** The filter row is folded away by default at every width; the button (`aria-expanded`, `aria-controls`) looks pressed while open and shows a green badge with the number of filters in use (`ingredientFilterCount`: filters with a value; the search isn't counted). Open/closed is kept for the visit (component state; no storage, not in the URL). Chips and Reset stay visible. Phones use the same button (the separate "Show filters (N on)" one is gone).
- [x] **Group by, one implementation** (`grouping.ts`: `groupRows` sections with key, label, count, items; rank then sort order: real values first, "none"/"awaiting review" last, MOA in code order with FRAC before IRAC; a row under each of its values). Guide: Cards no longer sub-group plant-incorporated protectants; the List keeps the protein sub-groups.
- [x] **Explore Group by** (`product-groups.ts`): None, Purpose, Technology, Company, MOA group, Signal word (most severe first), Crop (family, catalog site order). Active ingredient isn't offered (~190 sections, most products under several; the guide and the Active ingredient filter cover it). Products with several purposes / groups / crops are listed under each; a note says so ("880 products, 2,104 listings"), and the pager counts listings. Paging: the whole filtered list is grouped, then paged 25 listings at a time; a section split by a page repeats its heading as "… (continued)" with the section's full count. Reset keeps the grouping (as the sort). Card names are `aria-level` 4 under the h3 section headings (the element stays an h3 for the legacy CSS).
- [x] **Sticky, navigable group headings** (`GroupHeading.svelte`, both tabs, Cards and List): the current section's heading sticks below `var(--tabs-h) + var(--head-h)` (List: below the column headers, `--list-head-h`; phones: below the tab bar, kept since it's one ~45 px band). Each heading has a ↑ / ↓ toolbar naming the adjacent groups (one tab stop, arrows between the two buttons; disabled at the ends); it scrolls the target section under the stack and focuses its heading (`revealGroup`), changing Explore's page when the group starts on another. Items get `scroll-margin-top` of the stuck heading's height, so focus never lands under it. No jump-to-group menu (not cheap with per-heading toolbars; candidate if reviewers ask, e.g. for Company's ~270 groups).
- [x] **Shared URL names**: the guide uses Explore's names where the meaning matches (`q`, `purpose`, `frac`, `irac`, `crop`, `sort`, `group`, `view`), guide-only `chem`, `type`, `review`; Explore gains `group`. Parsing is tab-scoped (on `tab=ingredients` they're the guide's; elsewhere Explore's). Old `ing-*` links are read (whatever the tab; a new name wins) and rewritten on load.
- Open: Explore's results heading (count, data date, controls) now takes two lines on desktop, the controls under the count, since Group by sits beside Sort (the pinned row still fits on one at 1440 px); Company grouping makes ~270 small sections; does "listed under each" read well to reviewers, or should multi-valued groupings (Crop) list a product once under its first value?

### 4j. Toolbar and count line (user review, 2026-11-30)

- [x] Explore and the Ingredient guide: one row of controls (search, Cards/List, Sort, Group by, [Filters,] Download), then the applied-filter chips, then the result count on its own line (pinned too). Explore's grouping note joins the count line ("· 1,067 listings: products with several crops appear under each"); the "EPA data as of" date left the results head (it's in the hero and the footer).
- [x] Group headings' previous/next buttons: square, with solid triangles.

### 4. Embed and polish

- [ ] Compact embed layout (`?embed`), test inside an iframe on a page from a different origin
- [ ] Accessibility pass (the legacy app has live regions `a11y-alert`/`a11y-status`, focus restore). **Partly done:** `tests/e2e/a11y.spec.ts` runs axe-core (WCAG 2.0/2.1 A + AA) over the five tabs, both dialogs, an open accordion + select, the Download menu, the List view, the compare tray, the matrix with two products, the phone layout and `?embed`, with no exceptions; plus keyboard checks (focus never hidden under the sticky stack or the trays, dialog focus containment and restore). The only rule it found was `label-content-name-mismatch` (List label links, the cards' "+N more"), fixed. Colour contrast passes as is. Remaining:
  - Manual screen-reader pass (NVDA + Firefox/Chrome, VoiceOver on iOS/macOS): live-region wording, the Bits Select/Menu/Tooltip announcements, the matrix's `headers` cells.
  - Zoom/reflow at 200–400 % and Windows high-contrast (forced colours) are unchecked.
  - Keyboard order: on desktop the filter sidebar (about 8 stops) comes before the search box and the compare tray comes after the footer (DOM order = visual order; the hero's "Explore products" and the skip link help). Decide whether to change it.
  - axe can't judge everything (meaningful alt/labels, reading order); re-run the scans when the URL-state (4b) and design work land.
- [ ] Iterate on design beyond the legacy look (only after parity)
- [ ] Prune or consolidate the ~15 legacy markdown docs

### 5. Cutover

- [ ] Parity check against the legacy app using the "Try these checks" table in `legacy/README-upstream.md`
- [ ] Delete `legacy/` (keep anything still useful from its docs)

## Feature inventory (parity checklist)

Taken from the legacy `static/index.html`. Tick items when ported **and** tested.

**Data & sync**

- [x] Load catalog (products, scope, ingredient_reference, education, label_specs, meta)
- [x] Single-file mode: embedded snapshot, poll the published catalog every 5 min, offline fallback, keep filters/selection on refresh
- [x] Data currency display: "EPA data as of" (workbook date) and "catalog last changed" (`last_publication_at`), plus update history. **Intentional deviation:** no "last EPA check" time or 48-hour staleness warning, since checks no longer commit (see Phase 2)
- [x] Notice/warning banners, toast, screen-reader announcements

**Products tab**

- [x] Text search (name, registration number, synonyms/aliases)
- [x] Filters: 14 seed-treatment sites, purpose, manufacturer, technology, FRAC group, IRAC group, signal word (incl. "None reported" vs missing), RUP flag, data quality, registration date range (with start > end validation)
- [x] Sort, pagination (25/page), result count, applied-filter summary, reset
- [x] Mobile filter drawer
- [x] Product detail dialog: ingredients (%), PC code/CAS, registration status and dates, base formulation/distributor records, safety (signal word, RUP), label PDF link (EPA PPLS) and distributor fallback, EPA pest list, provenance (as in legacy, PC codes and the EPA pest list appear in the matrix and CSV exports, not the dialog; CAS numbers are not shown anywhere)
- [x] Compare checkboxes (max 4, persisted to localStorage), compare bar

**Comparison matrix tab**

- [x] Picker with search/add, selection cap and order, clear
- [x] Side-by-side rows: dates, ingredients, FRAC/IRAC, target pests, label specs, warnings, sources; label-version/composition guards; no efficacy content
- [x] Matrix CSV export, print / save PDF

**Ingredient guide**

- [x] Ingredient search, grid, per-ingredient details and product counts

**Treatment guide and Sources & updates tabs**

- [x] Treatment types, FRAC/IRAC, signal words and warnings, BMPs/handling (the master-era abbreviations guide is not in the Oct 19 UI and was not brought forward)
- [x] Sources, coverage and update details, 14-site counts, About and citation (Sources & updates), draft disclaimer (footer)
- [x] Fact sheet PDF download

**Exports & print**

- [x] Results CSV (all filtered rows across pages, provenance, CSV-injection-safe cells)
- [x] Label links CSV
- [x] Print: comparison matrix and product dialog (Oct 19). The master-era "Print this view" buttons were not brought forward

## Data cleaning (2026-11-30, branch `data-cleaning`)

EPA's APPRIL export title-cases every word ("Basf … Us, Llc", "Beck'S", "Maxim 4fs") and spells some registrants several ways; the Companies filter showed the duplicates. The casing is EPA's (the workbook cells read that way), so the fix is in the pipeline.

- [x] `pipeline/names.py` (v1's `strip`/`norm`/`looseNorm` in Python): casing and spacing only, from `reference/name-casing.json` (legal suffixes, acronyms, brand casing, formulation codes); `loose_key()` groups registrant spellings; reviewed merges in `reference/registrant-aliases.json` (Albaugh, BASF: punctuation only, with EPA company numbers). Different words never merge automatically.
- [x] Provenance: products keep `name_raw` / `registrant_raw`; search matches both, the results CSV has both, the label-links CSV the registrant. The frozen fixture lacks them (optional in the types).
- [x] `pipeline/name_audit.py` (v1's fuzzy report): alias audit, loose duplicates, near-misses, registrant merge candidates with EPA company numbers. Report only; manual command and the weekly job's run summary.
- [x] Republished (same EPA workbook): registrants 274 → 272; 561 registrant and 452 product display names changed; published as `name_cleaning`.
- [ ] **Decide the merge candidates** (`uv run python name_audit.py`): Novozymes BioAg / Biologicals; Syngenta Crop Protection / Syngenta Seeds; Sumitomo Biorational / its d/b/a MGK; Helena Agri-Enterprises d/b/a Helena Chemical / d/b/a Setre; Gowan Company / Gowan Seedtech; Four Star Seed Company / Four Star Seed North; Clorox Co. / Clorox Professional Products. Each is a separate EPA company number.
- [x] **EPA typos** (2026-11-30, branch `name-typos`): `reference/name-corrections.json` holds 23 hand-reviewed fixes (field, matched display text, fix, reason citing EPA's own spelling where there is one), applied after casing in `names.py`; 26 products show a corrected name or registrant ("Monsnato's"/"Mossanto's"/"Monsant's" → "Monsanto's", "Yielgard"-type → "YieldGard", "Porter Hybrios", "Pierson Seed Producrs", "Generic Crop Science, LCC", "Bi0-Trek", ...). `name_raw` / `registrant_raw` stay EPA's text; the product dialog's provenance list shows EPA's spelling when it differs by more than casing, spacing or a period ("EPA lists the name as …"). `name_audit.py` suggests new candidates (rare words near common ones, names misspelling their registrant, odd punctuation), lists stale entries, and skips the reviewed `not_typos` words. Published as `name_cleaning`.
- [ ] **Decide the remaining typo candidates** (left as published): names EPA cut off at its old 70-character limit ("… Monsanto's Yieldgar", "… Monsanto's Yie", "… Monsanto's Yield", "… Containing Monsanto's", "Helena … d/b/a Helena Chemical Comp"); "Protrition Feed" (registrant; maybe correct); "Frontiers Men, Inc." (registrant) vs its product "Frontiersmen Inc. Seed Hybrids …"; "Ottilie Ro Seed" vs product "Ottilie Farms Seed …"; "Hawkeye Hybrids, Inc. Containing Monsanto YieldGard" (no possessive).
- [ ] Not cleaned yet: `base_product_name` (raw EPA spelling, not displayed), the alternate brand names (`alternate_names_raw`, searched only), ingredient names (consistent per PC code; a few have double spaces, collapsed by HTML).
- [ ] More brand casing (e.g. "Dekalb", "Croplan", "Agsciences") only with a confirmed spelling; add to `name-casing.json`, then a forced data run.

## Labels: EPA-accepted vs manufacturer labels (investigated 2026-11-25)

**What we link (updated 2026-11-25):** `safety.label_url` is the newest PPLS file for the exact Section 3 registration that holds a **full** label. A PPLS file is EPA's stamped-label package: a 1–3 page EPA acceptance letter, then the EPA-accepted master label (bracketed optional text, alternate brand names and reviewer notes included, so not the marketed container label). The UI calls it "EPA-accepted label (PDF)" and says the PDF opens with EPA's letter.

**Supplemental-only files:** a full survey of the newest file for all 628 products (pypdf text, 2026-11-25) found only 3 products whose newest file is supplemental labeling without the full label: 264-968 Gaucho 600 (current, expires 2029), 62719-412 Laredo EC and 62719-493 Laredo EW (2007–08). Supplemental labeling that _includes_ the full label (e.g. 100-1648 Saltro, supplemental pages then the master label) is fine as is. 505 files had all four full-label sections; most of the rest are plant-incorporated-protectant (Bt trait) labels, which legitimately lack First Aid, plus 5 files with no extractable text. These files are listed in `pipeline/reference/label-files.json` (hand-reviewed); the pipeline links the newest full label and publishes newer supplemental-only files as `safety.supplemental_labels`, shown next to the label link. New supplemental-only files are **not** detected automatically; parsing every PDF weekly isn't worth it for ~0.5% of products. Add entries when one is found.

**Manufacturer (specimen) label sources:**

- **TELUS Agronomy** (formerly Agrian) and **CDMS**, both now TELUS. Labels are manufacturer-approved. Licensable through the **TELUS Label API (formerly the CDMS API)** for ag-tech use; no public pricing. Agrian's terms: database content is for general information and doesn't replace the manufacturer's label.
- **Greenbook** (Agworld/Semios): API by request, licensed commercially. Its terms (§9) restrict labels to individual non-commercial use and forbid giving third parties access or building a database from it; `/search` is disallowed in robots.txt.
- **Manufacturer websites:** no common structure (some behind sign-up); scraping would be brittle and is not planned. Retailers (e.g. FBN) also host specimen labels.
- **Plain link-outs** (search by reg number, no data copied) could not be verified: the Agrian/TELUS pages return 403 to automated fetches, CDMS search is JavaScript-only with no verified URL pattern, and Greenbook search is robots-disallowed.

## Backlog

- [ ] **Ask TELUS about the Label API** (formerly the CDMS API) for manufacturer specimen labels: terms for a non-commercial extension/university tool, and whether CPN's member universities already have a TELUS/CDMS relationship. If licensed: add a "Manufacturer label" link next to the EPA-accepted label, refreshed by the weekly job. Owner: the user / CPN. See "Labels" above.
- [ ] **"Widely used" ranking (sort option and/or badge).** No free product-level usage data was found (2026-11-25):
  - USGS county estimates are by active ingredient and [stopped including seed treatments in 2015](https://www.usgs.gov/data/estimated-annual-agricultural-pesticide-use-counties-conterminous-united-states-2013-17-ver-20).
  - NASS chemical-use surveys and EPA usage estimates are also by active ingredient.
  - Product-level data comes from Kynetec (paid; e.g. its dealer-applied corn seed treatment study).
  - In-catalog proxies don't work: distributor-record counts rank only Bt traits (MON 810: 174), while CruiserMaxx, Poncho and Gaucho score 0.

  Options:
  - (a) A CPN-specialist-curated list per crop in `pipeline/reference/` (honest: "Widely used, per CPN specialists").
  - (b) Kynetec data. Ruled out by the user (2026-11-25): far too expensive.
  - (c) **Our own popularity signal from usage analytics.** Log searches and product views (the v1 project already sends GA4 custom events `search`, `filter_change`, `view_product` from `src/lib/analytics.ts`). The pipeline would pull aggregated counts (e.g. product views over the last 90 days) through the GA4 Data API, using a service-account key as a GitHub secret, and publish a per-product score.
    - Caveats: low traffic makes the ranking noisy, so set a minimum threshold and show it only once there's enough data. A "most viewed" default sort feeds on itself, so offer it as an opt-in sort or a badge rather than the default. It measures interest among this tool's users, not field use, so label it "Most viewed here". GA's cookies in a cross-origin iframe need `SameSite=None;Secure`, as v1 does, and privacy-blocking browsers undercount.
    - A cheap first step: add the analytics events now (decide on the GA property: reuse v1's or a new one), let data accumulate, and decide on the ranking once there's a few months of traffic.

  Decide on the source before building any ranking.

- [ ] State registration selector: parked until a data source exists (see "Future: state registration").

## Code review (2026-11-30, three read-only reviewers; bugs spot-checked)

**Bugs (fix before the CPN review):**

- [ ] Explore grouped + List view: from page 37 on (grouped paging counts listings, `pageProducts` slices the ungrouped list) the List pill stays on but cards render (`app-state.svelte.ts` `pageProducts`, `ProductsTab` `{#if app.pageProducts.length && …}`).
- [ ] `?embed`: the body scrolls, not the window. CompareBar's focus-clearing `window.scrollBy`, `goTo`'s `window.scrollY` jump and the phone `scroll-padding-bottom` (on `html`) do nothing in an iframe.
- [ ] Phone toolbar rules address controls by position (`:nth-child(3)` meant Download; Group by is now 3rd), in ProductsTab and IngredientsTab.
- [ ] Pipeline: `refresh_epa.reference_links` merges previously published Greenbook/CDMS blocks back over `source-references.json`, so edits/removals never apply (2 stale entries).
- [ ] Pipeline: reference-driven product changes (label-files, source-references, fallback purposes) are reported as "Source data published" (e.g. bot commit 7851292); add reasons and an EPA-only comparison view.
- [ ] Pipeline: `purpose_basis` says "EPA product row" for 20 products whose purposes came from the reference or are "Unclassified"; 2 DPs have `purposes: []`.
- [ ] Workflow: data-update keeps a write token in `.git/config` during `pnpm install`; use `persist-credentials: false`, token only for push; pin third-party actions by SHA; `UV_LOCKED=1`; Pages deploy shouldn't cancel in progress on main; `git add` only the four data files.

**Latent bugs / risks:** ingredient filter matches display name vs record key inconsistently (works only because reviewed names equal their keys); `serializeState` rebuilds `categoryOptions` on every keystroke (~22 ms); `sanitizeSelection` doesn't dedupe (duplicate keyed-each crash); `carryOver` cutoff for catalogs without one; unknown signal words sort first; `localeCompare` without a locale in product sorts; `GroupHeading` sub-headings overwrite `--group-head-h` in the guide's List; `DocLayout` effect tracks the state it writes; pinned guide head with filters open can fill short windows; hard-coded "4"/"14" in copy; pipeline: header recorded on a possibly stale download (check Content-Length), failure output hides the message, non-atomic four-file write, published-catalog tests don't cover label-files/source-references/scope.

**Duplication / clean-up (refactor plan):**

1. Shared facets/sorts module for Explore (`filters.ts`) and the guide (`ingredients.ts`); table-driven URL spec per tab; one ingredient-identity module; one collator, one `slug`, one MOA index, per-catalog caches.
2. Shared tab-head components: `PinnedHead`, `AppliedChips`, `ResultStatus`, `SearchBox`; `tabsBottom()`/`PHONE` in `sticky.ts`.
3. Control styles: tokens (`tokens.css`), one field-trigger/in-use/clear/popup style for `FilterSelect` + `FilterMultiSelect`, `MatrixDownloadMenu` folded into `DownloadMenu`, tool-button class, tag-button base for `FilterTag`/`ExploreTag`, shared list-table CSS + `SortHeader`, `IngredientPill`.
4. Logic out of components (filter specs/choices, signal labels/tones, ProductDetail rules); split `app-state` (URL sync) and `ingredients.ts` (CSV).
5. Pipeline: one `reference.py` loader with validators; shared HTTP/regno/edit-distance helpers; meta built in one place, one timestamp per run; decide on the unused feed/research code (`sources.py`, `enrich`, ~450 lines).
6. Tests: shared Playwright fixtures/helpers, a11y timeouts configured once, no fixed sleeps; unit tests for `doc-sections`, `clipboard`, grouped paging, ingredient identity.

## Open decisions

- Embed mode: query param vs separate `embed.html` entry (leaning query param, one build)
- Catalog size strategy (see Phase 2)
- What to do about fact sheet generation (`build_fact_sheet.py`, reportlab)
- **For CPN reviewers:** Bt trait short names use the construct/event in EPA's name ("Bt Cry1Ab (PV-ZMBK07)"). Would trade or event names (e.g. "MON 810", "Herculex I") read better? Needs a curated mapping.
- Decided 2026-11-30: EPA "Antimicrobial" seed disinfectants and copper sulfate count as Conventional chemical (no fifth type); two-purpose ingredients list under both purposes when grouped; MOA tags drop the trailing "fungicides"/"insecticides".

## Follow-ups noticed

- [x] Removed the unused JSON-feed import path (`catalog.sync` / `filter_products` / `snapshot_validate`, `EPA_FEED_URL`) and the throwaway per-run SQLite DB. The rollback and 30%-loss guards now compare against the published catalog JSON. A forced real run produced byte-identical output.
- `pipeline/sources.py` (EPA PPIS fixed-width parser, Greenbook page scraper) is a manual research tool that no job uses; its output is "review material". Keep or drop: undecided.
