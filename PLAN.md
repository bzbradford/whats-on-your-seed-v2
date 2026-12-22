# Plan

Where things stand and what's next. Keep it short: each major feature gets its own plan in `docs/plans/<n>-<feature>.md` and one line here; settled decisions and research go in `docs/decisions.md`.

## Now

_2026-12-22._ The rebuild is live at https://seed-treatments.cpn-tools.workers.dev (GitHub Pages is still deployed too). The UI port, the pipeline, the first refactor and the Tailwind v4 migration are done. The weekly data job runs clean.

- **In progress:** fixes from the December code review, [plan 1](docs/plans/1-code-review.md). Its pipeline guards should land before EPA next changes its file.

## Feature plans

| #   | Plan                                                           | Status              |
| --- | -------------------------------------------------------------- | ------------------- |
| 1   | [Code review fixes and refactors](docs/plans/1-code-review.md) | in progress         |
| 2   | [Printed views](docs/plans/2-printed-views.md)                 | needs Ben's choices |

## To do

- **Embed layout:** make `?embed` properly compact and test it in an iframe on another origin. Needs a plan.
- **Accessibility, by hand:** NVDA and VoiceOver pass; zoom at 200–400%; Windows high contrast. Decide whether the filter sidebar (about 8 tab stops) should stay before the search box.
- **Cutover:** run the "Try these checks" table in `legacy/README-upstream.md` once more, then delete `legacy/` (git history keeps it).
- **Hosting:** move to a UW–Madison domain on AWS, one path per app, when it's available.
- **Shared look:** move the theme, `src/components/ui/` and `AppHeader` into a package for the CPN tools.
- **Names still to clean:** the remaining typo candidates (`docs/decisions.md`, "Names"), and brand casing once a spelling is confirmed.

## Questions for CPN

- Bt trait short names use the construct in EPA's name ("Bt Cry1Ab (PV-ZMBK07)"). Would trade or event names ("MON 810", "Herculex I") read better? Needs a curated mapping.
- Are the ingredient type overrides right (`pipeline/reference/ingredient-types.json`), especially copper sulfate pentahydrate and EPA's "Antimicrobial" disinfectants as conventional chemicals?
- Are the kept and excluded stored-grain calls in `scope.json` right? They were made from EPA site and ingredient data, not labels (e.g. Manzate Pro-Stick kept, Metabrom Q excluded).
- Does CPN or a member university have a TELUS/CDMS relationship? It decides whether manufacturer labels are possible (`docs/decisions.md`, "Labels").
- Combined purposes and unlisted distributor products: questions 6 and 7 in [plan 1](docs/plans/1-code-review.md).

## Parked

Background for each is in `docs/decisions.md`.

- State registration selector: no usable national data source.
- "Widely used" ranking: needs a CPN-curated list, or our own usage analytics.
- Splitting the catalog file: only if load time becomes a problem.
