# What's on Your Seed v2 — Claude guidance

## Project status

**Mid-conversion.** This repo is a fork of `danieham-97/crop-protection-network` (git remote `upstream`), a seed treatment database for the Crop Protection Network (CPN), originally generated with AI agents as one monolithic HTML page. We are rebuilding the frontend as a Svelte app with tests while keeping the Python EPA/APPRIL data pipeline.

- `PLAN.md` — roadmap, feature inventory (the port checklist), open decisions. Check it before starting work; tick items as they land.
- `HANDOFF.md` — current state for the next session or person: what works, what's in progress, gotchas. Update it at the end of every working session.
- `tmp/session-log.md` — untracked, gitignored running log of each session (what was done, commands run, dead ends). Append to it as you work; never commit it.
- The predecessor project, `../whats-on-your-seed`, is the style reference: same stack, and its CLAUDE.md conventions apply here unless this file says otherwise.

## Layout

- repo root: the Svelte app (`src/`, `tests/`, `public/`)
- `public/data/` — **pipeline output, committed**: `catalog.json`, `sync-status.json`, `update-history.json`, `epa-import-audit.json`. The weekly job commits here, only when the catalog changes.
- `pipeline/` — Python (uv). `reference/` holds the hand-curated inputs (scope, ingredient FRAC/IRAC reference, education text, label specs, source references).
- `legacy/` — the original app, **frozen** as the visual/behaviour reference for the port. `static/` is the **Oct 19 UI** (upstream `435c0bf`, see `legacy/REFERENCE.md`), the look the user chose; the later streamlined master UI is `git show 9b45623:legacy/static/index.html`. The other files in `legacy/` (docs, `.cjs` tests) are from the later version. Don't edit it; delete it at cutover.

**Port goal:** the legacy Oct 19 UI was replicated exactly (signed off by the user; pixel parity tests are retired). Design now iterates from that base. See PLAN.md Phase 3.

## Target architecture

- **Frontend:** Svelte 5 (runes only) + Vite + TypeScript (strict) + Tailwind v4, pnpm. Static output only, no backend.
- **Deploy:** GitHub Pages from `main`. We don't plan to merge back to `upstream` (a personal account); it's a reference only.
- **Build targets** (one codebase):
  1. Pages site: full-page view by default; `?embed` (or similar) gives a compact layout for iframing.
  2. Standalone single-file HTML (`vite-plugin-singlefile`) with the catalog embedded for offline use. It may poll the published Pages JSON for updates.
- **Tests:** Vitest for pure logic (filter/search/compare/CSV in `src/lib/`, framework-free TS), Playwright for browser/e2e, pytest for the pipeline.
- **Pipeline:** Python managed with uv, run by the weekly GitHub Actions job. It writes validated JSON that the frontend loads at runtime (Pages) or embeds at build time (single-file).

## Conventions

- **Visual tweaks: fix first, the user reviews, tests follow.** For purely visual changes, make the change and let the user look at it in their own dev server (`pnpm dev`, usually running in their VS Code terminal) instead of producing screenshot sets. Once they're happy, update the tests to match and commit. Behaviour, data and accessibility changes still get tests in the same change.

- Keep business logic out of `.svelte` files: put it in typed `src/lib/*.ts` modules with Vitest coverage. Components render state and dispatch.
- Use relative/`import.meta.env.BASE_URL` paths, never root-absolute URLs (Pages serves under a subpath).
- **Bits UI** (`bits-ui` 2.x, as in the v1 project) for controls that need it: `Popover` (via `FilterMultiSelect.svelte`, every product filter: a summary button opening a type-to-filter multi-select listbox; logic in `src/lib/multi-select.ts`), `Select` (via `FilterSelect.svelte`, the single-choice Sort and Group by: label above, `aria-labelledby` label + value, clicking the label opens it), `ToggleGroup` (Card / List pill), `DropdownMenu` (the products "Download" menu, `DownloadMenu.svelte`: Results CSV `#export`, Label links CSV `#export-labels`, Print this view `#print-results`; the Ingredient guide has its own with `#ingredient-export` and `#ingredient-print`; other tabs keep a small Print button), `Tooltip` (via `HeaderTip.svelte`, inside a `Tooltip.Provider`). Keep native elements where they work as well (checkbox groups, date inputs, `<dialog>`, print). Style Bits parts from a scoped wrapper with `:global(.part-class)`; portalled parts (select lists, tooltips) use uniquely named global classes. A Bits `Select` treats `''` as "nothing selected", so "All …" options map to a sentinel (see `FilterSelect`). Popup lists lock page scrolling (`preventScroll`) and their scroller has `overscroll-behavior: contain`, so the sticky header they hang from can't move under them. Keep keyboard and screen-reader behaviour at least as good as native, and cover it in e2e (`tests/e2e/app.spec.ts` "filter controls"). Product tags that toggle a filter use `FilterTag` (toggle button, `aria-pressed`).
- No CDN resources; the bundle and single-file build must be self-contained (fonts/logos included).
- The app must work in a cross-origin iframe: `localStorage` is optional (wrap in try/catch), outbound links use `target="_blank"`.
- Never hand-edit generated data JSON; change the pipeline or its reference inputs.
- **Styling:** `src/styles/legacy.css` is the Oct 19 `<style>` block (global, prettier-ignored; its `@font-face` lives in `src/styles/fonts.css`) and stays the base: components keep the legacy DOM, ids and class names it targets. Don't edit `legacy.css` for new work. Put new or changed styles in a scoped `<style>` block in the component, as in the predecessor (`@reference '../app.css';` plus semantic class names, `@apply` where Tailwind utilities help). Scoped rules win over the global legacy rules only with enough specificity, so target the component's own class (e.g. `.hero .shell`) rather than restating legacy selectors. Tailwind is loaded without preflight (`src/app.css`) so it can't disturb the legacy base.
- **Sticky stack** (`src/lib/sticky.ts`): the tab bar pins at every width (class `stuck`, thinner); on desktop the products search + toolbar row (`.results-head`, class `pinned`) pins under it as one compact row (the Ingredient guide's `.ingredient-head` likewise; only the visible tab's head may publish `--head-h`: `publishPinnedHeight` tracks an owner per variable); the filter sidebar and the List's column headers sit below both. No nested scrolling results panel on the full page. Rules: pin state comes from a zero-height sentinel above each part (so shrinking can't unpin it); `--tabs-h` / `--head-h` publish the _pinned_ heights only (so offsets don't move while pinning); `flowKeeper` adds a pinned part's lost height back as margin (so short pages can't loop between states); `:root { scroll-padding-top }` uses both variables, so focus, anchors and `scrollIntoView` land below. Anything new that sticks must sit below `var(--tabs-h) + var(--head-h)` and not change those parts' pinned height. Phones pin only the tab bar. Group by section headings (`GroupHeading`) stick below the stack while their section is in view (List views: their heading row's cell, below the column headers via `--list-head-h` set on the table; phones: below the tab bar); a section's items get `scroll-margin-top: var(--group-head-h)` (published on the section by the heading) so focus clears the stuck heading. The matrix's column headers follow these rules (natively sticky while the table fits; moved by script while it scrolls sideways, see `MatrixTab`).
- Business rules (search, filters, labels, safety, matrix, CSV, currency, sync) live in framework-free `src/lib/*.ts` with Vitest tests. `src/lib/app-state.svelte.ts` is the only runes module: thin glue that calls them. Components read `getApp()` (context) and render.
- Content correctness matters (pesticide registration data): preserve the legacy app's disclaimers, provenance and "missing/unreviewed" flags when porting.

## Commands

```bash
pnpm install            # pnpm only; version pinned via packageManager
pnpm dev                # Vite dev server
pnpm build              # Pages build -> dist/
pnpm build:standalone   # offline single file -> dist-standalone/index.html (catalog inlined)
pnpm preview            # serve dist/
pnpm test               # Vitest unit tests (tests/unit/)
pnpm test:e2e           # both builds, then Playwright against vite preview (4173) and the file:// standalone
python3 legacy/serve.py --port 8081 --no-browser  # view the legacy reference app (not used by tests)
pnpm lint / pnpm format # Prettier + ESLint (lint runs as the pre-commit hook)
pnpm check              # svelte-check, fails on any warning
pnpm verify             # lint + check + unit tests + both builds (CI also runs e2e)

cd pipeline
uv run pytest           # pipeline tests, incl. checks on the committed public/data/catalog.json
uv run ruff check . && uv run ruff format .
uv run python scheduled_update.py            # check EPA; writes public/data/ only if the catalog changed
uv run python scheduled_update.py --force    # download even if EPA's headers are unchanged
uv run python scheduled_update.py --output /tmp/out/catalog.json  # dry run (copy public/data/*.json there first)
uv run python name_audit.py  # report-only review of possible duplicate names and typos (registrants, products, ingredients); always exits 0
```

## Key files

- `src/App.svelte` — page shell (icon sprite, header, hero with `#hero-mode`, start strip, five tabs, notice, footer); mounts into `<body>` (legacy print CSS selects `body > header`/`body > main`)
- `src/components/` — one per tab: `ProductsTab` (+ `ProductCard`, `ProductList` for the List view, `ViewToggle`, `FilterMultiSelect`, `FilterSelect`, `FilterTag`, `DownloadMenu`, `RecordFlag`), `MatrixTab` (+ `MatrixCellView`, `ProductPicker` (type-to-search combobox), `MatrixDownloadMenu`), `IngredientsTab` (+ `IngredientCard`, `IngredientList`; filter bar behind a Filters button with the number in use, own Cards/List, Sort, Group by and Download); `GroupHeading` (Group by section heading on both tabs: sticky, "(continued)", ↑ / ↓ toolbar with one tab stop), `GuideTab` (+ `GuideContent`, `Abbreviations`), `DataTab` (+ `DataGrid`, which also holds the brought-forward About, data-currency and citation panels); the two reading tabs share `TabIntro` (title, intro, actions) and `DocLayout` (sticky "On this page" contents, `#guide-…`/`#sources-…` section fragments); `ExploreTag` (a tag that opens Explore filtered: guide tags with a count, matrix cell tags for one value); `DetailDialog` (+ `ProductDetail`, `IngredientDetail`), `CompareBar`, `Disclaimer` (master-era footer); small `Icon`/`IconSprite` (legacy `#icon-*` set plus a print icon), `PurposeBadge`, `ExtLink`, `LabelAction`, `SafetyBadges`, `SourceLinks`, `Abbreviations` (Treatment guide panel), `PrintViewButton`, `HeaderTip`
- `src/styles/legacy.css` — Oct 19 CSS, verbatim; `fonts.css` — Roboto Condensed `@font-face`; `embed.css` — minimal `?embed` rules
- `src/lib/app-state.svelte.ts` — `AppState`: catalog/status/history, filters, page, selection, view, `productView` ('cards' | 'list', remembered by `src/lib/preferences.ts` under `cpn-seed-view`; a link's `view=` wins without being saved), dialog, toast, live regions; `load()` / `poll()` (five-minute check of `sync-status.json`; `catalog.json` is refetched only on a new publication, both builds)
- `src/lib/filters.ts` (search/filters: list filters are `string[]`, any-of within, all-of across; `toggleFilterValues` for tags; `SORTS` (12 orders; list columns toggle a key and its reverse), pager, applied chips), `product-facts.ts` (reference lookup, FRAC/IRAC incl. `moaLabel()` "4A · Neonicotinoids", the one source of group labels for both tabs' options, tags and headings, signal word, RUP, quality, `epaSpelling()` for the dialog's "EPA lists the name as" rows, `purposeIcon()`, `compareMoaCodes`), `labels.ts` (EPA label PDF identity guards), `compare.ts` (selection cap/order, localStorage, matrix picker ranking `pickerMatches`, empty-state `commonIngredients`), `matrix.ts` (label-extract guards, matrix rows and their on-screen cell views; CSV text is the cell's `text`), `csv.ts` (exports, injection-safe cells), `ingredients.ts` (Ingredient guide: entries with short name, purposes, type and trait proteins; filters incl. Type, facet counts, `ingredientFilterCount()`, sorts, `groupIngredients()` for Group by, chips, CSV), `grouping.ts` (Group by on both tabs: `groupRows()` sections with key/label/count/items, rank-then-sort order, a row under each of its values; `moaGroupKey()`; `pageSections()` / `sectionPage()` for Explore's paging), `product-groups.ts` (Explore's `PRODUCT_GROUPS` and `groupProducts()`, the "listed under each" note), `group-nav.ts` (`revealGroup()`, the toolbar's keys), `ingredient-names.ts` (`shortIngredientName()` "Bt Cry1F (PHI8999)", `traitProteins()`; display only, the full EPA name stays the key), `currency.ts` (data dates, warnings, citation, history), `sync.ts` (fetch published files, `publicationChanged()`, carry filters over), `announcer.ts`, `print.ts` (Print this view, matrix print), `format.ts` (incl. `count()` for plurals), `guide.ts` (guide → Explore filters and counts, FRAC/IRAC group rows), `doc-sections.ts` (reading-tab sections, fragments, current section), `glossary.ts` (abbreviations data and filter), `clipboard.ts` (copy with iframe fallback)
- `src/lib/catalog.ts` — catalog/status/history validation (legacy's published-catalog checks), fetch with timeout, and `loadEmbedded()` (standalone only: catalog, sync-status and update-history inlined via `?raw`, dead-code-eliminated from the Pages bundle)
- `src/lib/url-state.ts` — shareable links (PLAN 4b): `serializeState()` / `parseState()` between the state and the query string (the parameter list is its header comment), validated against the catalog; parsing is tab-scoped: the Ingredient guide uses Explore's names where they match (`q`, `purpose`, `frac`, `irac`, `crop`, `sort`, `group`, `view`; guide-only `chem`, `type`, `review`) and only on `tab=ingredients`, so neither tab's link sets the other's filters (old `ing-*` links are read and rewritten); `withState()` keeps foreign params such as `embed`. `AppState.startUrlSync()` (called from `App.svelte`) applies it: tab switches and opening a dialog push, everything else replaces (search debounced), closing a dialog from the page steps back over its entry, `?embed` never pushes; popstate re-applies the URL. A link's `view` and `compare` win over localStorage without overwriting it. `UrlHost` lets unit tests use a fake history
- `src/lib/types.ts` — full catalog, sync-status and update-history types; `tests/unit/types.test.ts` checks them against `public/data` and the pipeline fixture
- `src/lib/assets.ts` — fact sheet URL: `public/assets/` on Pages, an inlined `data:` URL in the standalone file
- `tests/unit/` — Vitest; legacy `logic_test.cjs` cases run against the frozen `pipeline/tests/fixtures/catalog-2026-10-19.json.gz`
- `tests/e2e/app.spec.ts` (legacy `ui_test.cjs` behaviours, Oct 19 and later, plus overflow checks), `standalone.spec.ts` (file://, offline/online/outage)
- `vite.config.js` — both build modes, `$data` alias, Vitest config (under Vitest, Svelte compiles and resolves for the client, so `$effect` runs in unit tests of `app-state.svelte.ts`)
- `.github/workflows/deploy.yaml` — CI (web: lint, check, unit, builds, e2e; pipeline: ruff, pytest) and Pages deploy from `main`
- `.github/workflows/data-update.yml` — weekly, Mondays 06:30 America/Chicago (manual run has a `force` option): HEAD-check EPA → download only if changed → if `public/data/` changed, validate everything → commit → dispatch `deploy.yaml`. Unchanged weeks commit nothing; failures fail the job (GitHub emails) and write nothing.
- `pipeline/ingredient_types.py` — a type per ingredient name (PIP / Microbial / Biochemical / Conventional chemical) by rules plus `reference/ingredient-types.json` overrides with reasons; published as `ingredient_types`
- `pipeline/scheduled_update.py` — entry point for the weekly job (its docstring explains the write rules); `sync-status.json` holds EPA's last-seen `source_headers`; `catalog.py` holds scope/reference data, validation helpers, provider-feed `enrich()` and `publish()` (catalog assembly + loss guard vs the previous catalog); `refresh_epa.py` downloads/imports a workbook (also usable directly with `--workbook` for a local file); `appril_workbook.py` parses the EPA xlsx with stdlib only
- `pipeline/names.py` — display cleaning of EPA names: `company_display()` / `product_display()` (casing and spacing only, from `reference/name-casing.json`), `loose_key()` grouping, reviewed registrant merges from `reference/registrant-aliases.json` (each with a reason), then reviewed typo fixes from `reference/name-corrections.json` (display text → fix, with a reason; stale entries never fail the job). Products keep EPA's spelling as `name_raw` / `registrant_raw` (searched, and in the CSVs); `name` / `registrant` are display values. `pipeline/name_audit.py` reports merge candidates, near-duplicates, typo candidates (rare words near common ones, names misspelling their registrant, odd punctuation; reviewed words go in `not_typos`) and stale corrections, for review (never changes anything); the weekly job writes it to the run summary when it publishes (`continue-on-error`)

## Gotchas

- Changing pipeline logic or `pipeline/reference/*.json` doesn't change `public/data/` until the data job reprocesses: the weekly run skips the download when EPA's headers are unchanged. After merging such a change, run **Data update** with `force` (Actions → Data update → Run workflow), which validates and commits the result. This includes name cleaning (`name-casing.json`, `registrant-aliases.json`, `name-corrections.json`, `names.py`): a run whose only product changes are display names is published as `name_cleaning` ("source data unchanged"), not as new EPA data.
- Registrant merges beyond punctuation/case (different words, a d/b/a, a seeds vs. crop-protection arm) are never automatic: they can be distinct legal registrants. Add one to `registrant-aliases.json` only after review, with the EPA company numbers in its reason. The Companies filter compares `registrant` (the display name).
- Label links: `safety.label_url` is the newest _full_ EPA label; files hand-reviewed as supplemental-only are listed in `pipeline/reference/label-files.json` and published as `safety.supplemental_labels` (only on the products that have them). `src/lib/labels.ts` applies the same identity guards to both.
- Derived product fields: `name`/`registrant` (cleaned; EPA's in `*_raw`) and a distributor record's `pesticide_type` (its published base registration's; EPA's in `pesticide_type_raw`, only where they differ). `scheduled_update.py` compares EPA's values (`epa_values()`), so changes confined to derived fields publish as `name_cleaning` / `derived_fields` (`reference_updated`), not new source data. Add new derived fields to `DERIVED_FIELDS`.
- Ingredient reference entries list `purposes`; the published catalog also carries `purpose` (joined with " / ") for older app copies. Read purposes with `ingredientPurposes()`; ingredient types with `ingredientType()` (falls back for catalogs without `ingredient_types`, like the frozen fixture).
- `sync-status.json` is only rewritten when the catalog changes, so its `checked_at` is when the current catalog was produced, not the last check. Don't build a "last checked" UI on it; the Actions run history is the record of checks.
- Scheduled cron times avoid `:00` on purpose: GitHub delays or drops scheduled runs at the top of the hour under load.
- Pushes made with `GITHUB_TOKEN` don't trigger workflows, which is why `data-update.yml` dispatches the deploy explicitly.
- `pipeline/tests/test_published_catalog.py` checks the committed `public/data/` files, so a bad data commit fails CI.
- `gh` defaults to the `upstream` remote when one exists. `gh repo set-default` has been set to the fork locally; pass `-R bzbradford/whats-on-your-seed-v2` in fresh clones.
- TypeScript is pinned to 6.0.x: typescript-eslint and svelte-check don't support TS 7 yet.
- Playwright's `webServer` must invoke `vite preview` directly, not through `pnpm`, or the server is orphaned and Playwright hangs on exit.
- Don't `import` the catalog JSON as a module (TS would infer a type from 2.8 MB of JSON). Use `?raw` + `JSON.parse` + `parseCatalog`.
- `catalog.json` is loaded with `$state.raw` (never deep-proxied). Filter haystacks are cached per product object in a WeakMap.
- The Oct 19 reference really uses Roboto Condensed for headings (`--font-heading`), so `src/assets/roboto-condensed.ttf` is bundled (inlined in the standalone file; OFL licence in `src/assets/`). `legacy/BRANDING.md` says it's unused: that describes the later master UI, not `legacy/static/`.
