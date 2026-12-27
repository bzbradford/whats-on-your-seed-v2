# Plan

Where things stand and what's next. Keep it short: each major feature gets its own plan in `docs/plans/<n>-<feature>.md` and one line here; settled decisions and research go in `docs/decisions.md`.

## Now

_2026-12-27._ The rebuild is live on the CPN tools site, https://tools.cpn-tools.workers.dev/seed-treatments/, in the look the tools share, and at its own address, https://seed-treatments.cpn-tools.workers.dev (GitHub Pages is still deployed too). The weekly data job runs clean. The plan for the tools as a set, AWS and retiring the older addresses included, is `../cpn-tools-site/PLAN.md`.

## Feature plans

None open.

## To do

- **First real EPA change:** check the data job's run when it comes. EPA's file hasn't changed since September 22, so the new safety checks haven't met a new workbook.
- **Embed layout:** make `?embed` properly compact and test it in an iframe on another origin. Needs a plan.
- **Accessibility, by hand:** NVDA and VoiceOver pass; zoom at 200–400%; Windows high contrast. Decide whether the filter sidebar (about 8 tab stops) should stay before the search box.
- **Cutover:** run the "Try these checks" table in `legacy/README-upstream.md` once more, then delete `legacy/` (git history keeps it).
- **`AppHeader`,** the stand-in for the toolbar, goes once the app is only served on the tools site (the offline file needs a header still).
- **Names still to clean:** the remaining typo candidates (`docs/decisions.md`, "Names"), and brand casing once a spelling is confirmed.

## Questions for CPN

- Bt trait short names use the construct in EPA's name ("Bt Cry1Ab (PV-ZMBK07)"). Would trade or event names ("MON 810", "Herculex I") read better? Needs a curated mapping.
- Are the ingredient type overrides right (`pipeline/reference/ingredient-types.json`), especially copper sulfate pentahydrate and EPA's "Antimicrobial" disinfectants as conventional chemicals?
- Are the kept and excluded stored-grain calls in `scope.json` right? They were made from EPA site and ingredient data, not labels (e.g. Manzate Pro-Stick kept, Metabrom Q excluded).
- Does CPN or a member university have a TELUS/CDMS relationship? It decides whether manufacturer labels are possible (`docs/decisions.md`, "Labels").
- Combined purposes: is it right that the Fungicide filter now also finds products EPA lists only as "Fungicide/Fungistat" or "Fungicide And Nematicide"?
- Unlisted distributor products: EPA lists no sites for 251 active ones (e.g. Acceleron DC-509), so we count them but don't list them. Would an "also sold as" list on the base product help?

## Parked

Background for each is in `docs/decisions.md`.

- State registration selector: no usable national data source.
- "Widely used" ranking: needs a CPN-curated list, or our own usage analytics.
- Splitting the catalog file: only if load time becomes a problem.
