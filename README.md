# What's on Your Seed? v2

A searchable database of EPA-registered field crop seed treatments for the [Crop Protection Network](https://cropprotectionnetwork.org/). The data is checked weekly against EPA's APPRIL database and updated automatically when it changes.

**Live site:** https://tools.cpn-tools.workers.dev/seed-treatments/, with the other CPN tools; also at its own address, https://seed-treatments.cpn-tools.workers.dev/

- Compact layout for embedding in an iframe: [`?embed`](https://seed-treatments.cpn-tools.workers.dev/?embed)
- Offline single-file version: [whats-on-your-seed-standalone.html](https://seed-treatments.cpn-tools.workers.dev/whats-on-your-seed-standalone.html)
- Also published at https://bzbradford.github.io/whats-on-your-seed-v2/ (the original address)

> **Work in progress.** This is a rebuild, as a maintainable Svelte app, of a seed treatment database originally developed in [danieham-97/crop-protection-network](https://github.com/danieham-97/crop-protection-network). For now, the original app is kept unchanged in [`legacy/`](legacy/) as the reference. See [PLAN.md](PLAN.md) for what's next.

## How it works

1. **Pipeline** ([`pipeline/`](pipeline/), Python). A weekly GitHub Actions job ([`data-update.yml`](.github/workflows/data-update.yml)) asks EPA whether its APPRIL workbook has changed. If it has, the job downloads it, keeps the 14 seed-treatment sites in scope, and writes validated JSON to [`public/data/`](public/data/). It commits only when the catalog actually changes, so the git history of `public/data/` is the change log.
2. **Web app** (Svelte, at the repo root). The app loads that JSON. It is built and deployed to Cloudflare and GitHub Pages on every push to `main` and after each data update.

There is no server: everything is static files.

## Features

An index of what the app does. Items marked _(v2)_ are new or substantially changed in this rebuild; everything else carries over from the original tool. [Changes from the original](#changes-from-the-original) explains the differences in more detail.

**Data**

- Every active EPA registration (APPRIL workbook) that lists one of 14 field-crop seed-treatment sites: alfalfa, barley, cereal crops, corn, cotton (five delinting forms), small grains, soybeans (incl. edible) and wheat. Distributor (supplemental) records are linked to their base registration. Stored-grain products (grain protectants and fumigants that also list a grain seed-treatment site) are left out, from a reviewed list _(v2; the original left out deltamethrin products only)_. Scope rules and exclusions are in [`pipeline/reference/scope.json`](pipeline/reference/scope.json).
- Per product: active ingredients and percentages, PC codes, EPA registration status and dates, pesticide type, purposes, signal word, restricted-use flag, target pests, a link to the EPA-accepted label PDF, and where each value came from.
- A hand-curated ingredient reference: FRAC/IRAC group, chemical group / mode of action, purposes, synonyms. Reviewed label extracts for some products, and saved Greenbook/CDMS links.
- Records with missing or partial ingredient data are flagged, never hidden.
- Ingredient type (conventional chemical, biochemical, microbial, plant-incorporated protectant) _(v2)_; short display names for Bt traits _(v2)_; distributor records take their base registration's type _(v2)_.
- Cleaned display names (capitalization, reviewed company merges and typo fixes), with EPA's spelling kept, searchable and exported _(v2)_.
- Products whose registration was transferred link to their label under its former number, and say so _(v2)_. Distributor products show restricted use as "Not supplied", because EPA doesn't record it for them _(v2)_.
- Weekly automatic update that publishes only real changes, validated before it goes live _(v2; the original updated daily)_.

**Explore products**

- Search by product name, EPA registration number, alternate brand names, ingredient or company.
- Filters: crop / EPA site, purpose, FRAC group, IRAC group, company, technology (EPA pesticide type), signal word, restricted use; active ingredient and "hide distributor products" _(v2)_. Every list filter is multi-select with type-to-filter and option counts _(v2)_. Purpose matches each part of a combined EPA purpose, so "Fungicide And Nematicide" is found under both _(v2)_.
- Applied-filter chips and Reset; sort (12 orders); 25 per page.
- Card view; List view (sortable table) _(v2)_; phones always show the List, as compact cards, without the Card / List switch, and narrow windows show the List as compact cards too _(v2)_; Group by purpose, technology, MOA group, signal word or crop, with sticky group headings _(v2)_.
- Clickable tags on cards and rows filter by that value _(v2)_.
- Product details dialog: ingredients, registration and distributor details, safety (signal word, restricted use), label link with identity checks, provenance; "EPA lists the name as …" where the display name differs _(v2)_.
- Select up to four products to compare.

**Comparison matrix**

- Up to four products side by side: dates, ingredients, FRAC/IRAC, target pests, reviewed label specs, warnings, sources. No efficacy claims.
- Add products from one search box _(v2)_; tags in cells open Explore filtered by that value _(v2)_.
- CSV download and print / save as PDF.

**Ingredient guide**

- Every ingredient with its purpose, FRAC/IRAC group, chemical group and product count; details dialog listing its products.
- Filters, sort, Card / List view, Group by and CSV download, as on Explore _(v2)_; ingredient type _(v2)_; "Show in Explore" for its products _(v2)_.

**Treatment guide and Sources & updates**

- Treatment types, FRAC/IRAC groups, signal words and warnings, handling best practices, references; downloadable CPN fact sheet (PDF).
- Abbreviations and terms, with a filter _(v2, brought forward from a later version of the original)_.
- Sources & updates: about the tool, site counts, EPA data date, when the catalog last changed, update history, how to cite.
- Section links and an "On this page" menu; guide terms link to the matching products with counts; Copy citation _(v2)_.

**Across the app**

- Downloads: results CSV (EPA's product categories and registration status, beside each ingredient's reviewed purpose _(v2)_), label links CSV (with its export date and a note that the container, supplemental or state label may differ _(v2)_), ingredient list CSV _(v2)_, comparison CSV; Print this view on every tab _(v2)_: cards and details print portrait on your usual paper, tables (List views, the comparison) landscape _(v2)_. Each printout is headed with the tab, print date, EPA data date, filters in use and a link that reopens the view _(v2)_. Explore prints every match up to 100 products, or the current page of a longer list, labelled as such, with every ingredient listed _(v2)_.
- Shareable links: search, filters, sort, view, tab, open product and comparison are kept in the address, and Back works _(v2)_.
- Data-currency notices and warnings (offline, update failed), toasts and screen-reader announcements.
- Reworked phone layouts _(v2)_; checked automatically against WCAG 2.1 AA and usable by keyboard throughout _(v2)_.
- Disclaimer and data notes in the footer; a short notice above the tabs links to the full disclaimer _(v2)_. Printed product details carry the short notice; other printouts carry the EPA credit, the short notice, funding and the citation, and point to the full disclaimer online _(v2)_.

**Builds**

- Website; checks for a new publication every five minutes.
- Offline single file with the catalog built in; when online it checks the website for newer data every five minutes and falls back to its own copy.
- `?embed`: a slimmer layout without the site header, for iframes on other sites (works in a cross-origin iframe; a more compact layout is in progress) _(v2)_.

Not carried over: the state registration filter (no usable national data source yet; see [decisions](docs/decisions.md#state-registrations-parked)).

## Changes from the original

The rebuild starts from the October 19, 2026 version of the original tool (five tabs, cream header, filter sidebar), keeping its content, disclaimers and source notes.

**Data updates and cleaning**

- **Weekly instead of daily.** The update runs Mondays at 6:30 a.m. Central. It first asks EPA whether the APPRIL file has changed and downloads it only if it has. A new version is published only when the product data actually changes, so the update history lists real changes rather than daily timestamps. If an update fails, nothing is published and the maintainer is emailed.
- **Every update is checked before it goes live.** New data must pass the full test suite. The update also stops if it would remove an unusually large share of products, signal words, restricted-use flags or label links, if EPA renames a column the tool reads, or if the downloaded file doesn't match what EPA said it was.
- **Cleaner names.** EPA's export capitalizes every word ("Basf … Us, Llc", "Maxim 4fs"). The tool fixes capitalization for display, merges two companies listed under two spellings each (Albaugh, BASF), and corrects reviewed typos (e.g. "Monsnato's" → "Monsanto's"). EPA's original spelling is kept: it can still be searched, it's in the CSV downloads, and the product details show "EPA lists the name as …" where it differs. Only different spellings of the same company name are merged; related companies with different names (a subsidiary, a d/b/a trade name, a seeds division) stay separate, as agreed with CPN.
- **Stored-grain products left out by a reviewed list.** The original excluded every deltamethrin product, meant to keep stored-grain products out. The tool now uses a hand-reviewed list instead: four more stored-grain products (two pyrethrin grain-storage treatments and two fumigants) are now left out too, and every product that lists a grain or seed storage site has been checked. True seed treatments that also mention stored seed (e.g. Cruiser, Gaucho) stay. New products with storage sites are flagged for review at each update.
- **Better ingredient data.** Each ingredient has a type: Conventional chemical, Biochemical, Microbial or Plant-incorporated protectant. Long Bt trait names get short display names, e.g. "Bt Cry1Ab (PV-ZMBK07)". Ingredients with two uses list both (fluopyram is a fungicide and a nematicide). Distributor records take their base registration's type; before, most Bt-corn distributor records showed up as "Biochemical" because EPA lists them that way.
- **Clearer sources.** Where a product's purpose comes from the ingredient reference rather than EPA's own record, the product says so. Label links point to the newest _full_ EPA-accepted label; files checked by hand and found to be supplemental-only are shown separately. 64 products whose registration moved to another company had no label link; they now link to the label under its former number. EPA marks every distributor product as not restricted use, whatever its base product, so the tool shows "Not supplied" for those instead of "No". Active distributor products for which EPA lists no sites (about 250) are left out, and the Sources page now says so.

**Architecture and security**

- The tool was one large web page. It's now a structured app (Svelte, TypeScript) with automated tests covering search, filters, CSV downloads, accessibility, the data update and the published data files. Tests run on every change and before every data update.
- Everything the page needs (fonts, logo, fact sheet) comes with the app. It loads nothing from outside sites and needs no server or database.
- The update job has tighter security. It can't be redirected to another website and caps how much it downloads. Error messages hide links and access keys. Its permission to change the code is limited to the one step that saves new data. CSV downloads are protected so a cell can't run as a formula in Excel.
- Parts of the original that were never switched on were removed, including the unfinished live Greenbook/CDMS feeds and the SQLite record store. The saved Greenbook/CDMS links are kept.

**What users will notice**

- **One of the CPN tools.** On the CPN tools site it has the toolbar, title band, fonts and colors they all share, in place of the original's cream header.
- **Shareable links.** The address bar keeps the search, filters, sort, tab and open product, so a link to "soybean fungicides, FRAC 7" can be copied, and the Back button works.
- **Better filters.** Every filter allows several values, type-to-narrow and a count beside each option. The Fungicide filter now includes products EPA lists only as "Fungicide/Fungistat" or "Fungicide And Nematicide". New filters for active ingredient and for hiding distributor products. Tags on product cards (purpose, FRAC/IRAC group, company, crop) filter by that value.
- **Card or List view and Group by** on Explore and the Ingredient guide (purpose, type, MOA group, signal word, crop), with group headings that stay in view while scrolling. On phones the List shows as compact cards and is the only view.
- **Ingredient guide.** The same filters, sorting, List view and CSV download as Explore; each ingredient links to its products.
- **Comparison.** Products are added from one search box; the comparison downloads as CSV or prints.
- **Treatment guide and Sources.** Linkable sections with an "On this page" menu, guide terms linking to the matching products with counts, a filterable abbreviations list, and a Copy citation button.
- **Disclaimer up front.** A short notice above the tabs (also in the embedded version) says the tool is an educational reference, not a label, and links to the full disclaimer in the footer. Product cards say "EPA status date" rather than "Status", so the date isn't read as a current registration check.
- **Phones and accessibility.** Phone layouts reworked throughout; checked automatically against WCAG 2.1 AA and fully usable by keyboard.
- **Not carried over:** the state registration filter. The original had real data for only a handful of products, and there's no usable national source of state registrations yet.

**Standalone and embedded versions**

- **Offline file:** one HTML file with the full catalog built in, which works with no internet connection. When online, it checks the website every five minutes and switches to newer data if there is any.
- **Embedding:** `?embed` gives a slimmer version without the site header, for placing on another site such as cropprotectionnetwork.org. A more compact embedded layout is in progress.
- Both come from the same code as the main site.

## Development

Requires Node 24+ with pnpm, and [uv](https://docs.astral.sh/uv/) for the pipeline.

```bash
pnpm install
pnpm dev                 # local dev server
pnpm verify              # lint, type check, unit tests, both builds
pnpm test:e2e            # browser tests (first time: pnpm exec playwright install chromium)

cd pipeline
uv run pytest            # pipeline tests, including checks on the committed catalog
uv run python scheduled_update.py   # check EPA; update public/data/ if the workbook changed
```

## Limitations

The catalog reports federal EPA registration information. Federal registration does not establish state approval or confirm that a particular use is permitted. Always check the current product label, seed tag, and state requirements.
