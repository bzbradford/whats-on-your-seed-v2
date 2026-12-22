"""Check EPA for a new APPRIL workbook and publish the catalog only if it changed.

1. A HEAD request compares EPA's ETag/Last-Modified/Content-Length with the values
   recorded in sync-status.json. If they match, nothing is downloaded or written.
2. Otherwise the workbook is downloaded, staged and validated. Files are written
   only when the catalog content changes, or (status only) when EPA re-uploaded
   an identical workbook, so the next check can skip the download again. A catalog that
   changed while the workbook didn't (code, reference files) isn't new EPA data.
3. On failure nothing is written; the last published catalog stays in place and
   the caller (the GitHub Actions job) fails visibly.

Git history of public/data/ is the change log. No provider website scraping,
source credentials, or workbook files are published.
"""

import argparse
import copy
import hashlib
import json
import pathlib
import shutil
import sys
import tempfile
from types import SimpleNamespace

from catalog import atomic_write, atomic_write_all, now, product_facts, redact
from reference import ROOT
from refresh_epa import ALLOW_LARGE_CHANGE, probe_source
from refresh_epa import run as refresh

# The schedule is set by the cron in .github/workflows/data-update.yml; these describe it
# (tests/test_scheduled_update.py ScheduleTest checks they agree with the workflow).
WORKFLOW = 'https://github.com/bzbradford/whats-on-your-seed-v2/actions/workflows/data-update.yml'
SCHEDULE = {
    'kind': 'GitHub Actions',
    'cron': '30 6 * * 1',
    'timezone': 'America/Chicago',
    'workflow_url': WORKFLOW,
}
AUTOMATION = (
    'GitHub Actions: weekly on Mondays at 06:30 America/Chicago; '
    'downloads the EPA workbook only when it has changed'
)


def read_json(path, default=None):
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else copy.deepcopy(default)


def changes_between(old, new):
    before = {p['id']: product_facts(p) for p in old['products']}
    after = {p['id']: product_facts(p) for p in new['products']}
    changes = []
    for rid in sorted(before.keys() | after.keys()):
        a, b = before.get(rid), after.get(rid)
        if a == b:
            continue
        fields = sorted(
            k for k in (a or {}).keys() | (b or {}).keys() if (a or {}).get(k) != (b or {}).get(k)
        )
        changes.append(
            {
                'registration_number': rid,
                'action': 'added' if a is None else 'removed' if b is None else 'changed',
                'fields': fields,
            }
        )
    return changes


# Publications kept in update-history.json: a year of weekly runs.
MAX_HISTORY_ENTRIES = 52
# Per-record changes kept in an update-history entry. The UI shows only the counts, and
# the file is polled and embedded in the standalone build; git history of public/data/
# has the full diff.
MAX_HISTORY_RECORDS = 100


def history_records(changes):
    """The first MAX_HISTORY_RECORDS changes, plus how many were left out (if any)."""
    kept = {'records': changes[:MAX_HISTORY_RECORDS]}
    if len(changes) > MAX_HISTORY_RECORDS:
        kept['records_omitted'] = len(changes) - MAX_HISTORY_RECORDS
    return kept


# Display-only fields derived by names.py; their EPA values are name_raw / registrant_raw.
DISPLAY_FIELDS = {'name', 'name_raw', 'registrant', 'registrant_raw'}
# Saved Greenbook / CDMS links: reference/source-references.json, not EPA data.
SOURCE_REFERENCE_FIELDS = {'greenbook', 'cdms'}


def product_change_reasons(changes, new_workbook):
    """Why product records changed. Only a new workbook can bring new EPA data
    ('product_records'); from the same one, the change is ours: 'catalog_scope' (records
    added or removed), 'source_references' (saved Greenbook / CDMS links), 'name_cleaning'
    (display names only) or 'derived_fields' (anything else)."""
    if not changes:
        return []
    if new_workbook:
        return ['product_records']
    found = set()
    for c in changes:
        if c['action'] != 'changed':
            found.add('catalog_scope')
            continue
        fields = set(c['fields'])
        if fields & SOURCE_REFERENCE_FIELDS:
            found.add('source_references')
        rest = fields - SOURCE_REFERENCE_FIELDS
        if rest:
            found.add('name_cleaning' if rest <= DISPLAY_FIELDS else 'derived_fields')
    if 'derived_fields' in found:
        found.discard('name_cleaning')
    return [r for r in PRODUCT_REASONS if r in found]


# The reasons above that aren't new EPA data, in published order.
PRODUCT_REASONS = ('catalog_scope', 'name_cleaning', 'derived_fields', 'source_references')
# Top-level catalog keys built from reviewed reference files (and rules), not EPA data.
REFERENCE_KEYS = ('scope', 'ingredient_reference', 'ingredient_types', 'education', 'label_specs')


# Catalog meta that changes with every run or is covered by another reason; the rest
# (coverage_note, epa, source_acquisition, ...) is descriptive and republishes when its
# text changes ('catalog_metadata').
RUN_META = {
    'last_successful_sync',
    'source_checked',
    'imported_at',
    'status_date_end',
    'source_snapshot_date',
    'audit',
    'automation',
    'greenbook',
    'cdms',
    'last_update_summary',
    'source_updates',
}


def meta_text(catalog):
    return {k: v for k, v in catalog['meta'].items() if k not in RUN_META}


def workbook_sha(catalog):
    return (catalog['meta'].get('audit') or {}).get('sha256')


def publication_reasons(old, new):
    """Describe why a catalog must be republished, independently of check dates."""
    new_workbook = workbook_sha(old) != workbook_sha(new)
    reasons = []
    if old.get('mode') != new.get('mode'):
        reasons.append('mode')
    if old['meta'].get('automation') != new['meta'].get('automation'):
        reasons.append('automation')
    if meta_text(old) != meta_text(new):
        reasons.append('catalog_metadata')
    if new_workbook:
        reasons.append('epa_workbook')
    reasons += product_change_reasons(changes_between(old, new), new_workbook)
    # Reviewed references and scope can change independently of source data.
    for key in REFERENCE_KEYS:
        if old.get(key) != new.get(key):
            reasons.append(key)
    # meta.greenbook / meta.cdms: the saved links' state and counts.
    for key in ('greenbook', 'cdms'):
        if old['meta'].get(key, {}) != new['meta'].get(key, {}):
            reasons.append(key + '_metadata')
    return reasons


def publication_report(reasons):
    """(outcome, message). New source data means a new workbook, whatever else changed."""
    if 'epa_workbook' in reasons:
        return 'updated', 'Source data published.'
    if reasons == ['name_cleaning']:
        return 'reference_updated', 'Name display cleaning published; source data unchanged.'
    if any(k in reasons for k in (*REFERENCE_KEYS, *PRODUCT_REASONS)):
        return 'reference_updated', 'Reference or scope changes published; source data unchanged.'
    if reasons:
        return 'metadata_updated', 'Catalog metadata published; source data unchanged.'
    return 'unchanged', 'Sources checked; no new data. Published catalog unchanged.'


def check_download(headers, received):
    """The downloaded workbook must be the one the HEAD check described, or the new
    headers would be recorded against older content (a stale cache or a mid-upload
    replacement) and next week's check would skip the real update."""
    if not headers:
        return
    length = headers.get('content_length')
    if length and str(received.get('bytes')) != str(length).strip():
        raise ValueError(
            'Downloaded workbook size does not match the size EPA reported; try again later'
        )
    modified = headers.get('last_modified')
    if modified and received.get('last_modified') and received['last_modified'] != modified:
        raise ValueError(
            'Downloaded workbook date does not match the date EPA reported; try again later'
        )


def check_local_copy(path, old, headers, previous_headers):
    """--workbook reprocesses the published workbook without downloading it again: EPA must
    still have that file, and the local one must be identical to it."""
    if not headers or headers != previous_headers:
        raise ValueError('EPA has another workbook, or did not answer; run without --workbook')
    with open(path, 'rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != workbook_sha(old):
            raise ValueError('The local workbook is not the published one; run without --workbook')


def source_states(catalog, checked):
    """sync-status `sources` (also the catalog's meta.source_updates). Greenbook and CDMS
    have no live feed; their saved links come from reference/source-references.json."""
    saved = {
        'state': 'not configured; saved references only',
        'checked_at': None,
        'retrieved_on': None,
    }
    return {
        'EPA': {
            'state': 'checked',
            'checked_at': checked,
            'attempted_at': checked,
            'workbook_created': catalog['meta'].get('source_snapshot_date'),
            'source_url': 'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
        },
        'Greenbook': dict(saved),
        'CDMS': dict(saved),
    }


def run(args):
    output = pathlib.Path(args.output)
    status_path = output.with_name('sync-status.json')
    old = read_json(output)
    if not old or not old.get('products'):
        raise ValueError('An existing validated catalog is required for a scheduled update')
    previous_status = read_json(status_path, {})
    checked = now()
    workbook = getattr(args, 'workbook', None)
    try:
        headers = probe_source()
        if workbook:
            check_local_copy(workbook, old, headers, previous_status.get('source_headers'))
        elif (
            headers
            and headers == previous_status.get('source_headers')
            and not getattr(args, 'force', False)
        ):
            print(json.dumps({'outcome': 'not_modified', 'source_headers': headers}))
            return 0
        work = ROOT / 'private'
        work.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='scheduled-', dir=work) as directory:
            stage = pathlib.Path(directory)
            staged = stage / 'catalog.json'
            shutil.copyfile(output, staged)
            job = SimpleNamespace(
                workbook=workbook,
                verified_copy=bool(workbook),
                output=str(staged),
                allow_large_change=getattr(args, 'allow_large_change', False),
                # Registrations that leave scope get an EPA status observation in the audit.
                tracked_registrations=sorted(p['id'] for p in old['products']),
                automation=AUTOMATION,
                run_at=checked,
                download={},
            )
            if refresh(job):
                raise RuntimeError('Source update did not complete')
            if not workbook:
                check_download(headers, job.download)
            candidate = read_json(staged)
        changes = changes_between(old, candidate)
        reasons = publication_reasons(old, candidate)
        changed = bool(reasons)
        headers_changed = bool(headers) and headers != previous_status.get('source_headers')
        outcome, message = publication_report(reasons)
        counts = {
            k: sum(x['action'] == k for x in changes) for k in ('added', 'changed', 'removed')
        }
        summary = {'outcome': outcome, 'products': len(candidate['products']), 'changes': counts}
        if not changed and not headers_changed:
            print(json.dumps(summary))
            return 0
        if not changed:
            # EPA re-uploaded an identical workbook: record its headers only.
            status = dict(previous_status, source_headers=headers)
            atomic_write(status_path, json.dumps(status, ensure_ascii=False, indent=2))
            print(json.dumps(dict(summary, outcome='headers_updated')))
            return 0
        status = {
            'state': 'success',
            'outcome': outcome,
            'publication_reasons': reasons,
            'checked_at': checked,
            'last_publication_at': candidate['meta']['imported_at'],
            'message': message,
            'scheduler': SCHEDULE,
            'sources': source_states(candidate, checked),
            'workbook_sha256': candidate['meta']['audit']['sha256'],
            'source_headers': headers or previous_status.get('source_headers'),
            'changes': counts,
        }
        history_path = output.with_name('update-history.json')
        history = read_json(history_path, {'schema_version': 1, 'updates': []})
        entry = {
            'checked_at': checked,
            'published_at': status['last_publication_at'],
            'outcome': outcome,
            'publication_reasons': reasons,
            'message': message,
            'workbook_created': candidate['meta']['source_snapshot_date'],
            'workbook_sha256': candidate['meta']['audit']['sha256'],
            'counts': counts,
            **history_records(changes),
        }
        history['updates'] = ([entry] + history['updates'])[:MAX_HISTORY_ENTRIES]
        candidate['meta']['last_update_summary'] = counts
        candidate['meta']['source_updates'] = status['sources']
        # All acquisition and validation has completed before publication. Every file is
        # staged before any is replaced; sync-status.json goes last because its
        # source_headers decide whether the next run downloads at all (written early, a
        # failed swap would leave the old catalog behind headers that skip the update).
        atomic_write_all(
            [
                (history_path, json.dumps(history, ensure_ascii=False, indent=2)),
                (
                    output.with_name('epa-import-audit.json'),
                    json.dumps(candidate['meta']['audit'], ensure_ascii=False, indent=2),
                ),
                (output, json.dumps(candidate, ensure_ascii=False)),
                (status_path, json.dumps(status, ensure_ascii=False, indent=2)),
            ]
        )
        print(json.dumps(summary))
        return 0
    except Exception as exc:
        # The reason, with endpoint URLs and tokens removed (`redact`).
        print(
            'Scheduled update failed ('
            + type(exc).__name__
            + '): '
            + redact(exc)
            + ' Nothing was written; the published catalog is unchanged.',
            file=sys.stderr,
        )
        return 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default=str(ROOT.parent / 'public/data/catalog.json'))
    parser.add_argument(
        '--force',
        action='store_true',
        help='Download and reconcile even if EPA reports the workbook is unchanged',
    )
    parser.add_argument(
        '--workbook',
        help='Reprocess this local copy of the published workbook instead of downloading it',
    )
    parser.add_argument('--allow-large-change', action='store_true', help=ALLOW_LARGE_CHANGE)
    return run(parser.parse_args())


if __name__ == '__main__':
    sys.exit(main())
