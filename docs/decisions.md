# Decisions and research

What was decided and why, where the code alone doesn't say. Add to it when a decision is made; the full record of the build is in `docs/history/`.

## Direction

- **Look (2026-11-25):** the original tool's Oct 19 version, without its hero art. It was matched pixel for pixel, signed off, and has been free to change since.
- **CPN tool:** sanctioned by CPN and carries CPN's identity. The original repo is a reference only; we don't merge back.
- **Hosting (2026-12-21):** Cloudflare `workers.dev` for now, later UW–Madison AWS. Since 2026-12-27 on the CPN tools site at `/seed-treatments/`; decisions about the tools as a set are in `../cpn-tools-site/docs/decisions.md`.
- **Shared look (2026-12-27):** the tokens, fonts, toolbar and title band every CPN tool uses come from `@cpn/ui`. This app's own tokens and parts stay here until another tool needs them.
- **Toolbar (2026-12-27):** under `/seed-treatments/` on the CPN tools site the page starts with the tools' shared toolbar; at this app's own address and in the offline file, where its links wouldn't work, `AppHeader` stays (`src/lib/tools-site.ts`). The title area is the tools' shared green title band, with the yellow label "Seed treatment database"; the short disclaimer and the data line moved out of it, above the tabs (`ToolNotes`).
- **Phones (2026-12-14):** always the List, as compact cards. No Card / List switch.
- **Explore's List (2026-12-22):** compact cards up to 1100px, because the table's columns overlap beside the sidebar. In both views, product cards use two columns down to 880px and one below.
- **Back button (2026-12-22):** `compare=` is read only when a link is first opened, so Back never discards or restores comparison picks.
- **Module splits (2026-12-22):** the review advised against splitting the large `src/lib` modules further, merging the Explore and Ingredient guide tabs, or merging the two List tables.

## Printing (2026-12-22)

- **Explore prints every match up to 100 rows** (`PRINT_LIMIT`; about 25 pages as a List, 35 as Cards), otherwise the current page, labelled as one page of the results.
- **Nothing is cut short on paper:** every ingredient, names in full, and the matrix's pest lists open.
- **Short footer:** the EPA credit, "Educational reference only", funding, the citation, and where to read the full disclaimer. Ben: the short notice is enough on paper.
- **Two print signals:** the browser's print events and the print media type, because DevTools' emulation sends no events. The printed count is plain CSS, so it's right without either.
- Pages print portrait on the reader's paper; the List views and a filled matrix print landscape.

## Data updates

- **Weekly, and only real changes are committed.** The job compares EPA's file headers first, so most weeks download nothing. No timestamp-only commits: git history of `public/data/` is the change log. One exception, which touches no files: after 45 days without a commit the job pushes an empty one, because GitHub switches off schedules after 60 quiet days and doesn't document that re-enabling the workflow restarts the clock (2026-12-22).
- **No "last checked" time or staleness warning in the UI.** Follows from the above: an unchanged week leaves no trace in the published files. The Actions run history is the record of checks.
- **Status and catalog are paired** by `last_publication_at` and `imported_at`, so a refresh never sticks on an old catalog (2026-12-22).
- **Catalog not split.** 2.8 MB, about 287 KB gzipped. Moving `target_pests_raw` to its own file would bring it to about 126 KB, but complicates compare, CSV and the offline file.
- **No live Greenbook or CDMS feeds.** Only the hand-saved links in `source-references.json`.

## Scope: stored-grain products (2026-12-01)

CPN wants them out, but no rule on EPA's data separates them: grain protectants list grain "(Seed Treatment)" sites, and real seed treatments (Cruiser, Gaucho) list Stored Grain or Stored Seeds. So every product with a storage site is reviewed by hand into `scope.json`, as `excluded_registrations` or `kept_storage_products`; distributor records follow their base. The weekly audit reports unreviewed ones.

## Distributor records (2026-12-22)

- **Restricted-use flag:** EPA puts "N" on every distributor record, so it is published as "Not supplied". When EPA flags the base registration, the record says so.
- **Unlisted products:** EPA names no sites for some active distributor products of listed registrations (251 in the September 2026 workbook). They are counted in the coverage note, not listed. Open question for CPN: an "also sold as" list on the base product.

## Names

- **Company merges (CPN, 2026-12-01):** merge only spellings of one name. Subsidiaries, d/b/a names and seeds divisions stay separate. Reviewed pairs kept apart are in `registrant-aliases.json` `kept_separate`.
- **EPA's spelling is always kept** (`name_raw`, `registrant_raw`), searchable and exported.
- **Typo candidates still undecided**, published as EPA has them:
  - cut off at EPA's old 70-character limit: "… Monsanto's Yieldgar", "… Yie", "… Yield", "… Containing Monsanto's", "Helena … d/b/a Helena Chemical Comp"
  - "Protrition Feed"
  - "Frontiers Men, Inc." (its product says "Frontiersmen Inc.")
  - "Ottilie Ro Seed" (its product says "Ottilie Farms Seed")
  - "Hawkeye Hybrids, Inc. Containing Monsanto YieldGard" (no possessive)
- **Not cleaned:** `base_product_name`, `alternate_names_raw` and ingredient names.

## Ingredients and filters

- EPA "Antimicrobial" seed disinfectants and copper sulfate count as conventional chemicals.
- An ingredient with two purposes is listed under both when grouped.
- A combined EPA purpose ("Fungicide And Nematicide", "Fungicide/Fungistat") counts under each part in filters, counts and Group by; EPA's wording stays on display and in exports (2026-12-22, to confirm with CPN).
- The "Missing ingredients or percentages" filter matches only `missing` and `partial` records. Distributor records with their base's ingredients are complete.

## Labels (researched 2026-11-25)

**What we link.** `safety.label_url` is the newest file in EPA's label system (PPLS) for the exact Section 3 registration that holds a full label. It opens with EPA's acceptance letter and is EPA's master label, not the one on the container, so the UI says "EPA-accepted label".

**Supplemental-only files.** Of 628 newest files surveyed, 3 held only supplemental labeling (Gaucho 600, Laredo EC, Laredo EW). They're listed in `label-files.json`. New ones aren't detected automatically: reading every PDF weekly isn't worth it for 0.5% of products.

**Transferred registrations (2026-12-22).** EPA leaves older labels under the number a product had before it was transferred. We link such a file only when the product's own EPA transfer history names that number, and say which number it is filed under. 64 products.

**Manufacturer labels** would need a license or an agreement:

- TELUS Label API (formerly CDMS; TELUS also owns Agrian): manufacturer-approved labels, no public pricing. The one worth asking about.
- Greenbook: commercial API. Its terms forbid giving others access or building a database, and its robots.txt disallows search.
- Manufacturer sites have no common structure. No search link pattern could be verified for any provider.

## State registrations (parked)

No national bulk source exists. NPIRS (Purdue) is search-based with paid subscriptions, which universities can get; Kelly covers about 39 states, search only; New York and California offer downloads. The data source has to be settled before any UI. The original's state filter had real data for 3 products, so it wasn't ported. A filter would plug into `src/lib/filters.ts`, matrix rows into `src/lib/matrix.ts`.

## "Widely used" ranking (parked)

No free product-level usage data exists. [USGS estimates](https://www.usgs.gov/data/estimated-annual-agricultural-pesticide-use-counties-conterminous-united-states-2013-17-ver-20) are by active ingredient and dropped seed treatments in 2015; NASS and EPA figures are also by ingredient. Kynetec has it but costs too much. Counting distributor records ranks only Bt traits.

Two workable options:

- **A CPN-curated list per crop**, labelled as CPN's judgement.
- **Our own usage analytics** (GA4 events, as in v1), pulled in by the pipeline and labelled "Most viewed here". It measures interest, not field use; low traffic needs a minimum threshold; it should be an opt-in sort, since a default would feed itself. Adding the events early is the cheap first step.
