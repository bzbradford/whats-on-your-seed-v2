# Handoff

_Last updated: 2026-12-21_

## For Ben to check (start here)

**2026-12-21 (`3c1a90e`, pushed): Cloudflare deploy.** Live at https://seed-treatments.cpn-tools.workers.dev, deployed from CI (secret `CLOUDFLARE_API_TOKEN`: a Worker-scoped CI/CD token from the Worker's settings, "Individual Workers Editor" on `seed-treatments` only; enough for `wrangler deploy`). E2E 175 passed. Added `wrangler.jsonc` (assets-only Worker `seed-treatments`, CPN account), `public/_headers` (CORS on `data/*`, checked live), the `deploy:cloudflare` script and a `deploy-cloudflare` job in `deploy.yaml` (runs beside the Pages deploy on `main`, so the weekly data job's redeploy updates both). `SITE_URL` (`src/lib/currency.ts`: citation and the standalone file's data URL), the README links and the tests now use the workers.dev address (the standalone file isn't being distributed, so no old copies to keep polling Pages). `/whats-on-your-seed-standalone.html` 307-redirects to the extensionless path on Cloudflare (works; default `html_handling`).

**2026-12-14 (branch `tailwind`, not pushed).** New direction: the tool will sit under a CPN parent site with the other CPN tools, all on Tailwind v4; the ROI app (`../cpn-roi-app/web`) is the reference. Plan, goals and the CSS audit: `docs/tailwind-migration.md`; checklist: PLAN.md phase 6. Committed (`acb6c68`): stage 1 (Tailwind set up, layers, no visual change) and step 0 (tokens), reviewed by Ben. E2E 174 passed on stage 1.

**Wave C (merged into `tailwind`, `15a26a6`; E2E 174 passed; Ben OK 2026-12-14: ingredient dialog h3s stay 24px, the missing-ingredient warning prints):** steps 4 (cards, dialogs) and 7 (matrix, compare bar). Notes in `docs/tailwind-migration.md` "Notes from wave C". Next: wave D (step 6 tab heads, then 8 App, then 9 preflight) by the lead.

**Wave D, step 6 (tab heads; Ben OK 2026-12-14; E2E 174 passed):** TabIntro on Explore and the guide, `pinned:` variant, counts 18px. Notes in `docs/tailwind-migration.md` "Notes from step 6". Next: step 8 (App.svelte), then 9 (preflight).

**Wave D, step 8 (App.svelte; Ben OK 2026-12-14; E2E 175 passed; plus print fixes, follow-up in PLAN Backlog):** `AppHeader`, `Hero`, `TabBar` components, `embed:` variant. Notes in the migration doc. Next: step 9 (preflight).

**Wave D, step 9 (preflight; Ben OK 2026-12-14; E2E 175 passed):** preflight in layer base; base.css keeps only what preflight doesn't cover plus the restored defaults. Notes in the migration doc. Branch review done (three agents); fixes committed, see the migration doc's "Branch review". Phone view (Ben OK): phones always show the List (compact cards) on Explore and the Ingredient guide, no Cards / List pill; the saved choice and a link's `view=` still apply on wider screens. Hero start buttons removed (Ben); "Full disclaimer" link fixed. `tailwind` merged into `main` and deployed to Pages 2026-12-14 (CI run 49467883463: 175 e2e passed). Branch and the old agent worktree deleted.

**Wave B (committed, reviewed by Ben; E2E 174 passed):** steps 2, 3, 5 by three agents; combined style diff against `77885ef` matches their reports (summary in the session scratchpad). Notes in `docs/tailwind-migration.md` "Notes from wave B".

**Wave A (committed `77885ef`):** decisions taken (standard type scale, one card frame, this app leads the shared look). New primitives in `src/components/ui/` (`card`/`Card`, `callout`/`Callout`, `eyebrow`, `factList`, `popupPanel`, `popupOption`), not yet used anywhere; badges 13 → 12px; phone notices 13 → 14px. Next: commit, then B1–B3 agents ("Waves" in `docs/tailwind-migration.md`).

**Step 1 (committed, reviewed by Ben; E2E 174 passed): shared Button and Badge.** `src/components/ui/` (`variants.ts` with tailwind-variants, `Button.svelte`, `Badge.svelte`); base.css buttons now start unstyled. Checked with the computed-style diff against step 0; what changes on purpose:

- Buttons: one outlined look (white, grey-green border, dark green text, 6px corners) for every secondary button (pager, Reset filters, "Explore … →" links in the guide/sources/dialog/matrix, Copy citation, dialog Close / Print, Print this view, the guide's PDF link, Download, Filters, group ↑/↓); one quiet look (dark green text) for Reset / Clear / Show in Explore; phone "Show results" is now a solid green button; reading-tab actions are 44px tall like the rest.
- Names that open a dialog (card titles, List rows, matrix columns, the product dialog's ingredient table) underline on hover, nothing else; "+N more" and the ingredient dialog's product links are underlined green text with a light tint on hover.
- Badges: one shape (6px corners, 13px semibold) in five tones: neutral (purpose, plain signal word, guide/source tags), green (chips: crops, sites, groups, FRAC/IRAC codes, applied filters), caution (WARNING, restricted use, ingredients missing), danger, info (ingredient types). Neutral signal badges and chips get the slightly stronger border; dialog site/group chips are semibold now.
- Print: tags print as badges with borders (purpose tags printed as plain text before).
- E2E not run (per CLAUDE.md, after your look).

**2026-12-02 (on `main`, not pushed):** footer acknowledgments (EPA APPRIL credit, NIFA funding), class lint, `legacy.css` dissolved, e2e locators converted (PLAN.md "Styles and test hooks"). `pnpm verify`-equivalent checks and `pnpm test:e2e` (175) pass on the merge.

1. **Look over the CSS move in `pnpm dev`:** meant to be invisible. Most likely places for a slip: hover on the compare bar buttons and the hero's second button, the pinned heads, product dialog on a phone (spacing between rows), matrix section headings, print preview. Not machine-checked: a product dialog with supplemental labels, the loading notice.
2. **Footer:** your layout (funding under "About label links", legal-review note in the disclaimer heading); `.label-help` restored.
3. Then push `main`.

**2026-12-01 (merged into `pre-review`):** phone toolbar round (PLAN.md 4k): Explore's Filters button + panel under the toolbar on phones, two-row phone toolbars (Download icon-only), shorter placeholders, half-width reading-tab actions; Tailwind removed; #5 kept (+ a guard test); #6 done (heads pin from 960 px; the guide's filter row folds away while pinned). Items 1–6 below are settled; next is 7 (push, PR #4).

The R1–R7 refactor is done and merged into `pre-review` (not pushed: PR #4 still shows the older head). Everything passes locally on `decf83c`: `pnpm verify` (485 unit), `pnpm test:e2e` (174), pytest (137).

1. **Look at R5's visible changes in `pnpm dev`** (everything else in R1–R7 was checked pixel-identical by before/after screenshots):
   - Comparison tab after "Clear all": the Download button is now enabled and reachable by Tab; its menu opens with Comparison (CSV) and Print greyed out (was: the whole button dimmed and skipped). Matches Explore and the guide.
   - Ingredient guide "Filters" button hover (closed): border stays grey-green like Download's (was light green).
   - Print (Print this view): a List view printed on a narrow page (<700 px, e.g. A4 with wide margins) stays a table instead of cards; Explore's print drops the sort marks and the Sort / Group by / Cards-List row (matching the guide).
   - Not visible, for screen readers: a tag with 0 products (none today) is focusable with its title, `aria-disabled`; group heading toolbars are named "Alfalfa: other groups" etc.
2. **Toolbar order** (done with you 2026-11-30, committed): Sort, Group by, Cards|List, (Filters), Download on both tabs; Explore phones two rows. The guide on phones is still three rows (pill + Filters, then Download): fine, or make Download icon-only on phones?
3. **Guide chemistry filter** (R1 now filters by chemical group; options should look the same): quick look at the guide's Chemical group filter and card tags.
4. **Decide on Tailwind** (R5 recommendation: drop it). No component uses a utility or `@apply`; `svelte.config.js` has no `vitePreprocess`, so `@apply` wouldn't even work, and PreviewBanner's `@reference '../app.css'` is never processed (both builds warn "Unknown at rule: @reference" and it ships verbatim in the CSS). Options: (a) add `vitePreprocess()` and really use `@apply`, (b) utilities in markup, (c) remove Tailwind (dependency, plugin, `app.css`, the `@reference`) and rewrite the Styling convention as "scoped CSS + `src/styles/tokens.css` and the shared stylesheets". At minimum remove the dead `@reference`.
5. **Keep the new `catalog_metadata` publication reason?** (R6) Before, only `meta.automation` changes triggered a publication, so meta text fixes could never publish. Now other descriptive meta does ("Catalog metadata published"). Kept; revert `6fe0c69`'s logic if you'd rather meta waits for real EPA changes.
6. **Pin only the guide's toolbar row?** With the filter row open the pinned head can take ~300 px of a short window. After R4 it's a small IngredientsTab-only change.
7. **Then:** push `pre-review`, let PR #4's CI run, mark it ready and merge; send the Pages link to CPN.
8. **For CPN** (PLAN.md "Open decisions"): Bt trait names. Answered 2026-12-01 and done (branch `stored-grain-scope`): registrant merge candidates stay separate (`kept_separate` in `registrant-aliases.json`); stored-grain products are excluded by reviewed lists in `scope.json` instead of the deltamethrin rule (880 → 876 products; data already republished on the branch, no forced run needed after merging). **Check:** the kept/excluded calls in `scope.json` (made from EPA site and ingredient data, not labels), e.g. Manzate Pro-Stick kept, Metabrom Q excluded.

## Where things stand

- Repo: `bzbradford/whats-on-your-seed-v2`, started as a fork of `danieham-97/crop-protection-network` (reference only; we won't merge back). Detached from it on GitHub 2026-12-21 and the local `upstream` remote removed; its commits (e.g. `435c0bf`) remain in our history. Default branch is `main`.
- Live: https://seed-treatments.cpn-tools.workers.dev (since 2026-12-21; Pages at https://bzbradford.github.io/whats-on-your-seed-v2/ still deployed) (also `?embed` and `/whats-on-your-seed-standalone.html`). `main` now serves the full Oct 19-style UI (PR #1 merged 2026-11-25; live render checked: 880 products, 5 tabs, no errors).
- **Phase 1 (scaffold) and Phase 2 (pipeline) done.** See PLAN.md.
- **Phase 3 (UI port with exact visual parity): done and merged to `main` (PR #1).** The target changed: the user's chosen look is the **Oct 19 version** of the legacy app (upstream `435c0bf`, now in `legacy/static/`, see `legacy/REFERENCE.md`), not the streamlined master UI that `phase-3-ui` ported. `phase-3b-ui` re-ports onto Oct 19 (five tabs, cream hero, sidebar filters, cards, icons, Roboto Condensed), without the hero art or any state registration UI, and with the later About/citation/disclaimer/data-currency/online-refresh features brought forward. PLAN.md Phase 3 lists every deviation, where the brought-forward content sits, and the Oct 19 oddities kept on purpose.
- Tests: Vitest unit tests and Playwright behaviour tests. The 23 Oct 19-vs-new screenshot comparisons (all at 0 px) were retired after the user signed off on the look.

## Current round: pre-review (branch `pre-review`, 2026-11-30)

The site goes to a few CPN colleagues for feedback from the Pages URL (feedback comes by email). The tool is CPN-sanctioned: identity is CPN's. On `pre-review`, not yet merged:

- CPN identity: footer no longer says "not reviewed or endorsed by CPN"; citation cites the Pages site; the "Preview for CPN review" banner and the disclaimer's "pending CPN legal review" note were removed 2026-12-14; a short disclaimer notice now sits in the hero, linking to the full one in the footer.
- URL state (PLAN 4b): `src/lib/url-state.ts` (params in its header comment), push/replace rules in `app-state.svelte.ts`.
- Filter option counts and "show an ingredient's products" (PLAN 4b).
- "Missing ingredients or percentages" filter = missing/partial only (was every non-verified record).
- Axe checks (`tests/e2e/a11y.spec.ts`) and the two fixes they found.
- EPA typo corrections (`pipeline/reference/name-corrections.json`, 23 entries); the dialog shows "EPA lists the name as …" when the display differs in words.
- Filter controls (PLAN 4c): every list filter is a type-to-filter multi-select (`FilterMultiSelect.svelte`, Bits Popover; logic in `src/lib/multi-select.ts`); `Filters` list fields are `string[]`; card/List tags toggle filters (`FilterTag.svelte`); FRAC/IRAC natural order (`compareMoaCodes`); popup lists no longer scroll the page.
- Filter review (4d): Active ingredient multi-select, "Hide distributor products"; Ingredient data and status dates only via old links; changed filters get a green fill and a × clear. Footer is a full-width band below `<main>` with "About label links" and the draft disclaimer as headed sections. Favicon from the CPN badge.
- Other tabs brought to Explore's standard (PLAN 4e–4g): Ingredient guide (filter bar, tags, List view, `ing-*` URL params, own pinned head; `publishPinnedHeight` tracks an owner per variable), Comparison matrix (`ProductPicker`, Download menu, pinned column headers, `ExploreTag` cells), Treatment guide and Sources (`TabIntro`, `DocLayout` contents with `#guide-…`/`#sources-…` anchors, `ExploreTag` links with counts, glossary filter, copy citation). `app.showProducts(patch)` opens Explore with just those filters.
- Dialog: backdrop click closes; focus ring on the title only for keyboard; purpose icons on ingredient pills (`purposeIcon()`).
- `E2E_PORT` lets parallel checkouts run e2e without sharing a preview server.
- Ingredient data and cards (PLAN 4h, branch `ingredient-data`): distributor records take their published base registration's pesticide type (`pesticide_type_raw` keeps EPA's; Technology counts Biochemical 254 → 82, PIP 85 → 259); a type per ingredient (`ingredient_types`, `pipeline/ingredient_types.py` + `reference/ingredient-types.json`); short ingredient names (`src/lib/ingredient-names.ts`); purposes as lists; new guide cards, Type filter (`ing-type`, old `ing-tech` read) and Group by (`ing-group`). Data republished from the same EPA workbook as `reference_updated` (`derived_fields`, `ingredient_reference`, `ingredient_types`).
- Grouping and controls (PLAN 4i, branch `group-and-controls`): one MOA label source (`moaLabel`: "4A · Neonicotinoids") for both tabs' FRAC/IRAC options, the guide's tags and group headings; Sort and Group by labels above their controls (label click opens; named label + value); the guide's filters behind a Filters button with a green count badge (also on phones); shared Group by lib (`grouping.ts`), Explore Group by (`product-groups.ts`; paged listings, "(continued)" headings); sticky group headings with a ↑ / ↓ toolbar (`GroupHeading.svelte`, `group-nav.ts`); the guide's URL params share Explore's names (`ing-*` still read).
- Data cleaning (PLAN "Data cleaning"): `pipeline/names.py` cleans EPA's naive casing for display (`name_raw`/`registrant_raw` keep EPA's spelling; search matches both; CSVs export both); `reference/name-casing.json`, `reference/registrant-aliases.json` (Albaugh, BASF merged: 274 → 272 companies); `name_audit.py` fuzzy report (also in the data job's run summary). update-history entries keep at most 100 records.
- **Refactor R1–R7 (2026-11-30/12-01, PLAN.md "Code review and refactor", all ticked):** shared facet/sort engine (`facets.ts`, `sorts.ts`), `ingredient-identity.ts`, table-driven URL state, `url-sync.ts` / `page-dom.ts` out of AppState, `ingredient-csv.ts` / `ingredient-groups.ts`; shared tab heads (`PinnedHead`, `SearchBox`, `AppliedChips`, `ResultStatus`); shared styles (`src/styles/tokens.css`, `field-controls.css`, `tags.css`, `list-table.css`, `doc.css`; `ClearButton`, `SortHeader`, `IngredientPill`; `MatrixDownloadMenu` folded into `DownloadMenu`); pipeline `reference.py` (loader + checks per reference file), `fetch.py`, `catalog_meta()`, one timestamp per run, schedule test against the workflow cron; removed `sources.py`, the unconfigured Greenbook/CDMS feed path (and its secrets in `data-update.yml`), `refresh-history/`, `mefenoxam`; e2e helpers in `tests/e2e/fixture.ts`. `public/data` republished (`102c9e8`, same EPA workbook, no EPA values changed). Agent worktrees now live in `.claude/worktrees/` (ignored by git, Prettier, ESLint).

## Next

1. The checks in "For Ben to check" above, then push and merge PR #4; send the Pages link to CPN (feedback by email). Afterwards: an end-user usability round.
2. `data-update.yml` changes (R0 pins, `persist-credentials: false`, push token; R6 dropped the feed secrets) are untested until the next Monday run or a manual dispatch: watch the first run.
3. Open questions for CPN reviewers are in PLAN.md "Open decisions".
4. Parked: state registration; "widely used" ranking; App's tab bar still has its own pinning wiring (`pinnedHead()` in `sticky.ts` could cover it).

## Things to know

- **Weekly data job** (`data-update.yml`, Mondays 06:30 Central): most weeks it finishes in seconds and commits nothing. When it commits, it's as github-actions[bot] with a summary like "Update catalog from EPA: … (2 added, 1 changed, 0 removed)", then it redeploys Pages. Run `git pull` before working. Its validation runs `pnpm test:e2e` (behaviour tests only; the screenshot comparisons are gone).
- `pnpm test:e2e` builds both targets and serves `dist/` with `vite preview` on 4173 (`E2E_PORT` to change it; Playwright reuses a running server on that port, so parallel checkouts need different ports).
- Styling: page-wide rules in `src/styles/base.css`, shared looks in the other `src/styles/` sheets, everything else scoped in its component (`legacy.css` is gone). Bits UI is used for Popover (filters), Select (Sort), ToggleGroup, DropdownMenu and Tooltip (CLAUDE.md "Conventions").
- Products tab has Cards and List views (pill in the results toolbar; remembered in localStorage), a Download menu, and a sticky stack (tab bar at every width; search + toolbar on desktop). See CLAUDE.md "Sticky stack" before adding anything sticky. See CLAUDE.md "Conventions" and "Gotchas" (Svelte whitespace/text-node pitfalls).
- Catalog split was deferred: Pages serves the 2.8 MB catalog gzipped at ~287 KB. Reasoning in PLAN.md Phase 2.
- Label PDFs are **not** in the repo. Products link to EPA PPLS PDFs. The only committed PDF is the CPN fact sheet (`public/assets/`, generated by `pipeline/build_fact_sheet.py`, needs `uv sync --extra factsheet`).
