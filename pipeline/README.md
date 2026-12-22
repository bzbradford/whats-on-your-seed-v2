# Data pipeline

Builds `public/data/` from EPA's APPRIL workbook and the hand-curated files in `reference/`. Python standard library only, managed with uv. Background on scope, names and labels is in [`docs/decisions.md`](../docs/decisions.md).

```bash
uv run pytest                                 # includes checks on the committed public/data/
uv run ruff check . && uv run ruff format .
uv run python scheduled_update.py             # check EPA; write only if the catalog changed
uv run python scheduled_update.py --force     # download even if EPA's headers are unchanged
uv run python scheduled_update.py --output /tmp/out/catalog.json  # dry run (copy public/data/*.json there first)
uv run python scheduled_update.py --workbook FILE  # reprocess a local copy of the published workbook
uv run python refresh_epa.py --workbook FILE  # import a local workbook
uv run python name_audit.py                   # report possible duplicate names and typos; changes nothing
```

## Modules

| File                   | Does                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `scheduled_update.py`  | The weekly job: header check, change detection, write rules (see its docstring)          |
| `refresh_epa.py`       | Downloads and imports a workbook; attaches the saved Greenbook/CDMS links                |
| `appril_workbook.py`   | Parses the xlsx; applies scope                                                           |
| `catalog.py`           | Assembles and publishes the catalog: metadata, loss guard, atomic writes, log redaction  |
| `names.py`             | Display names: casing, then reviewed company merges, then reviewed typo fixes            |
| `ingredient_types.py`  | A type per ingredient, by rule plus reviewed overrides                                   |
| `reference.py`         | One checked loader per `reference/*.json` file, and shared helpers                       |
| `fetch.py`             | All HTTP: redirects rejected, reads capped                                               |
| `name_audit.py`        | Review report: names, stale reference entries, unreviewed storage products               |
| `build_fact_sheet.py`  | Regenerates the fact sheet PDF (`uv sync --extra factsheet`)                             |

## Weekly job

`.github/workflows/data-update.yml`, Mondays 06:30 Central. It asks EPA for the workbook's headers, downloads only if they changed, validates everything, commits only if `public/data/` changed, then dispatches the deploy (pushes made with `GITHUB_TOKEN` don't trigger workflows). A failure writes nothing and fails the job, so GitHub emails. The cron avoids `:00` because GitHub delays runs at the top of the hour. GitHub also switches off schedules after 60 days without repository activity, so after 45 quiet days the job pushes an empty commit.

## Rules

- **Never hand-edit `public/data/`.** Change the code or a reference file.
- **Reference and logic changes need a forced run.** The weekly job skips the download when EPA's file is unchanged. After merging, run **Data update** with `force` (Actions → Data update → Run workflow).
- **New EPA data means a new workbook.** When the workbook's sha256 hasn't changed, whatever changed came from our code or reference files, and is published as `reference_updated` or `metadata_updated`, never `updated`.
- **Every EPA column the code reads is in `REQUIRED`** (`appril_workbook.py`), so a renamed one fails the job.
- **Large drops fail.** Publishing stops when registrations disappear, or a site, signal words, restricted-use flags, label links or ingredients drop to 0 or by more than 30% (`check_coverage()` in `catalog.py`). Sites added, removed or renamed in `scope.json` aren't compared. If the drop is intended, for example a long list of new exclusions, run **Data update** with `force` and `allow_large_change`.
- **Ingredient types never block an update.** An ingredient no name rule knows takes EPA's type; the audit lists it so a rule or override can be added.
- **Every reference file** has `_about` and `schema_version: 1`, and a loader in `reference.py`; a test fails otherwise. Reviewed entries carry a reason.
- **`sync-status.json` is rewritten only when the catalog changes.** Its `checked_at` is when the current catalog was produced, not the last check.
- **Unreviewed storage products** reported by the audit go in one of the two lists in `scope.json`, then a forced run.
