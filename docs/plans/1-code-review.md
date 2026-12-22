# 1. Code review fixes and refactors

_Status: everything below is fixed and merged locally (2026-12-22). Waiting for Ben to look at the visible changes, then push._

Four read-only reviews: `src/lib`, the UI, the pipeline, and tests and deploy. Everything passes today (487 unit, 175 e2e, 141 pytest) and nothing is failing in production. Line numbers are as of `5c55fbb`. Items marked † were read in the code but not reproduced.

## Questions

**Answered by Ben, 2026-12-22: go with every suggestion below.** 6 and 7 are still worth confirming with CPN.

1. **Transferred registrations (item 1.5).** 64 products have no label link because EPA still files the label under the old number. Link it when EPA's own transfer history names that number, and say so in the UI? _Suggested: yes._
2. **Distributor restricted-use flags (1.4).** EPA puts "N" on every distributor record, even where the base product is restricted. Show "Not supplied" instead of "No"? _Suggested: yes, and note it when the base is restricted._
3. **Explore's List on narrow windows (3.4).** Columns overlap from 701px to about 1240px. Use the phone's compact cards up to 1100px, or fold the sidebar away and drop columns? _Suggested: compact cards._
4. **Back button and comparisons (3.5).** Back can discard a product just added to the comparison. Read `compare=` only when a link is first opened? _Suggested: yes. Back would no longer undo comparison edits._
5. **CSV columns (2.2).** Add "EPA product categories" and rename "Purpose" to "Ingredient purpose (reviewed)"? _Suggested: yes._
6. **For CPN: combined purposes.** The Fungicide filter shows 385 products and leaves out 26 that EPA lists only as "Fungicide/Fungistat" or "Fungicide And Nematicide", such as CruiserMaxx Vibrance Cereals. Nematicide misses 6. Match the parts? _Suggested: yes._
7. **For CPN: unlisted distributor products.** 251 active distributor products (e.g. Acceleron DC-509) are left out because EPA lists no sites for them, and the site doesn't say so. _Suggested: count and disclose them now; ask CPN about an "also sold as" list on the base product._

## Stage 1: pipeline safety

EPA's file hasn't changed since September 22, so the scheduled job has never processed a new workbook. Do 1.1 and 1.2 before it does.

- [x] **1.1 A renamed EPA column publishes as a success with data missing.** Renaming the signal word, restricted-use and label columns wiped all three from all 876 products, and the job and its tests passed. Add every column the code reads to `REQUIRED` (`appril_workbook.py:22`), and fail in `catalog.publish()` when a site, signal words, label links or ingredients drop to 0 or by more than 30%.
- [x] **1.2 A new biological ingredient can block every update.** `test_ingredient_types.py:64` runs on live data and fails when the name rules don't know a genus. Run it on the fixture, and report live disagreements in `name_audit.py`.
- [x] **1.3 The schedule may be switched off after 60 quiet days.†** GitHub does this in public repos, and unchanged weeks commit nothing. Have the job re-enable its own workflow, and confirm that resets the timer.
- [x] **1.4 Distributor restricted-use flags** (question 2), `appril_workbook.py:234`. 187 records. None has a restricted base today.
- [x] **1.5 Labels of transferred registrations** (question 1), `appril_workbook.py:205` and `labels.ts`.
- [x] **1.6 Scope changes are announced as new EPA data**, `scheduled_update.py:157`. If the workbook's hash is unchanged it can't be new data. Classifying by hash first also removes much of the 165-line comparison.
- [x] **1.7 Pest names show a literal `&amp;`** in the matrix and its CSV for about 110 products. Unescape in the pipeline.
- [x] **1.8 Tidy-ups:** reference entries nothing uses (methyl bromide, pyrethrins, sulfuryl fluoride, company 1021 in `kept_separate`); the unused `etag` in `download_workbook()`; the stale docstring in `build_fact_sheet.py`.
- [x] Count and disclose the unlisted distributor products (question 7), then one forced data run for the whole stage.

## Stage 2: CSV export

- [x] **2.1 "Not reviewed" on reviewed ingredients**, `csv.ts:108`. Thiamethoxam (IRAC 4A) exports FRAC "Not reviewed" beside its review date. 814 of 1,524 rows. Say "None", as the ingredient CSV does, from one shared helper.
- [x] **2.2 EPA's product purposes are missing** (question 5). For 411 products every row says "Unclassified" although EPA lists purposes.
- [x] **2.3 "EPA status in supplied export" says "Yes" on every row.** Write the real status (542 registered, 330 conditional, 4 other).
- [x] **2.4 Tests:** assert full rows for a few products. Today, breaking the IRAC column fails no test; the same goes for the matrix's pest text.

## Stage 3: UI bugs

- [x] **3.1 Clicking a card's text jumps the page to the end** when a product is picked for comparison, `CompareBar.svelte:34`. So do the skip link and tabbing into the panel. Ignore focus targets too tall to fit.
- [x] **3.2 Next and Previous leave you at the bottom** of the new page from 960px up, `ProductsTab.svelte:184`. Scroll the results to the top.
- [x] **3.3 `?embed` prints one page only**, `embed.css:3`. Limit the height and overflow rules to screens.
- [x] **3.4 Explore's List is unreadable in narrow windows** (question 3). Purpose text prints over the signal word. Also "WARNING" breaks across lines at 1280px.
- [x] **3.5 Back can discard comparison picks** (question 4), `app-state.svelte.ts` `#applyUrl`.
- [x] **3.6 Anything typed before the catalog loads is wiped**, `app-state.svelte.ts` `#setup`.
- [x] **3.7 A refresh can stick on the old catalog** if the status file updates before the catalog does, `poll()` and `load()`. Advance the status only when the two files' dates agree.
- [x] **3.8 On phones, a link to a later tab opens with that tab off-screen.** Call `revealTab()` when `TabBar` mounts.
- [x] **3.9 Focus is lost when the window crosses 700px** with focus in the filters, `ProductsTab.svelte:135`.
- [x] **3.10 Small:**
  - curly apostrophes find nothing in search
  - "None assigned" may be skipped by screen readers
  - the footer reserves the compare tray's space twice
  - "14-site scope" is hard-coded at `DataGrid.svelte:405`
  - clicking the matrix picker's note closes the list
  - a repeated announcement isn't read again†

## Stage 4: speed and cleanup

- [x] **4.1 About 0.3 s of avoidable work at startup.** `productsWithIngredient` rescans every product for each of 184 ingredients (200 ms or more; one pass takes under 10). `guide.ts` `moaRows` counts the whole catalog once per code; use one `facetCounts` call.
- [x] **4.2 Shared code:** the focus-restore effects in both tabs; the FRAC/IRAC tags and compare handler in `ProductCard` and `ProductList`; the tag wiring in `IngredientCard` and `IngredientList`; the option lists built in both `app-state` and `url-state`.
- [x] **4.3 Dead code:** button size `lg`, `FilterSelect`'s non-compact branch, unused props on `ViewToggle` and `ExploreTag`, the `arrow` icon, and the open/restore logic in `print.ts` with the test that can't fail on it (`app.spec.ts:1181`).
- [x] **4.4 Comments:** drop references to old plan numbers and parity ("PLAN 4i", "4a.5", "Oct 19"), and correct the ones that call the Cloudflare address "GitHub Pages".
- [x] **4.5 Split `read_workbook()`** (320 lines) into scan, build and audit, checked byte for byte. Only alongside stage 1.

## Stage 5: tests and deploy

- [x] **5.1 Browser test on the published catalog.** Site e2e tests all use the October fixture, so the weekly job barely tests new data in a browser. One small spec: each tab, a dialog, a matrix, no page errors.
- [x] **5.2 Cloudflare token.** Any branch's workflow could read it. Moved to the `cloudflare` environment, limited to `main` (Ben, 2026-12-22; checked).
- [x] **5.3 `deploy.yaml`:** add job timeouts, don't build twice, and try more Playwright workers (e2e is 6 of the build job's 7.5 minutes).
- [x] **5.4 Trim the slow e2e tests:** the 80–200 key-press loops in `a11y.spec.ts`, the wheel test at `app.spec.ts:560`, and cases unit tests already cover.
- [x] **5.5 Split `app.spec.ts`** (2,274 lines) by area. Easier to find and run tests; not faster.
- [x] **5.6 DevTools packages** bring the only serious audit warnings (Windows, development only). Update or remove all five.

## Done differently

- **1.3** The job pushes an empty commit after 45 quiet days. GitHub doesn't document that re-enabling a workflow restarts its 60-day clock.
- **3.7** Status and catalog are paired by `last_publication_at` and `imported_at`, which agree in every published version. The dates first suggested agree only in the latest two.
- **4.2** The three-line compare handler stays in both product views; sharing it wasn't simpler.
- **5.6** The DevTools packages stay at 0.8, because the current Vite doesn't accept 0.9. Updating two indirect packages cleared the audit.
- **Added:** `scheduled_update.py --workbook FILE` republishes from a local copy of the current EPA file.

## Follow-ups

- Explore's List as cards leaves the right half empty near 1100px. Two columns inside the card would fill it.
- E2e tests for the List's new layout, once Ben is happy with it.
- Watch the first deploy with the environment token, and the first data job after a real EPA change.

## Leave alone

Reviewers advised against splitting the large `src/lib` modules further, merging the Explore and Ingredient guide tabs, or merging the two List tables. The shared parts are already extracted.
