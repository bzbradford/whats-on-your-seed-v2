"""Check EPA for a new APPRIL workbook and publish the catalog only if it changed.

1. A HEAD request compares EPA's ETag/Last-Modified/Content-Length with the values
   recorded in sync-status.json. If they match, nothing is downloaded or written.
2. Otherwise the workbook is downloaded, staged and validated. Files are written
   only when the catalog content changes, or (status only) when EPA re-uploaded
   an identical workbook, so the next check can skip the download again.
3. On failure nothing is written; the last published catalog stays in place and
   the caller (the GitHub Actions job) fails visibly.

Git history of public/data/ is the change log. No provider website scraping,
source credentials, or workbook files are published.
"""

import argparse
import copy
import json
import os
import pathlib
import shutil
import sys
import tempfile
from types import SimpleNamespace

from catalog import atomic_write, atomic_write_all, now, product_facts, redact
from names import NOT_SUPPLIED
from reference import ROOT, source_url
from refresh_epa import probe_source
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
# Fields the pipeline derives from EPA's values (name cleaning, a distributor record's
# pesticide type inherited from its base registration, the notes describing both, and
# purposes, which fall back to the reviewed ingredient reference when EPA lists no pest
# category; `pest_categories` keeps EPA's). EPA's own values are compared by
# `epa_values()`.
DERIVED_FIELDS = DISPLAY_FIELDS | {
    'pesticide_type',
    'pesticide_type_raw',
    'notes',
    'purposes',
    'purpose_basis',
}
# Saved Greenbook / CDMS links: reference/source-references.json, not EPA data.
SOURCE_REFERENCE_FIELDS = {'greenbook', 'cdms'}
# The label link and its supplemental-only files: EPA's file list, split by the review in
# reference/label-files.json.
LABEL_FIELDS = ('label_url', 'label_date', 'label_basis', 'supplemental_labels')


def epa_name_values(p):
    """The EPA spellings of a product's names (catalogs before cleaning stored them as is,
    with a blank registrant published as "Not supplied")."""
    return (
        p.get('name_raw', p.get('name')),
        p.get('registrant_raw', p.get('registrant')) or NOT_SUPPLIED,
    )


def newest_label_file(safety):
    """The newest label file EPA lists (full or supplemental): unchanged by how
    label-files.json classifies the files."""
    files = [(safety.get('label_date') or '', safety.get('label_url'))] + [
        (x.get('date') or '', x.get('url')) for x in safety.get('supplemental_labels') or []
    ]
    files = [f for f in files if f[1]]
    return list(max(files)) if files else None


def epa_values(p):
    """A product's EPA values only: derived and reference-driven fields replaced by (or
    reduced to) what EPA published."""
    q = {
        k: v
        for k, v in product_facts(p).items()
        if k not in DERIVED_FIELDS | SOURCE_REFERENCE_FIELDS
    }
    q['name'], q['registrant'] = epa_name_values(p)
    q['pesticide_type'] = p.get('pesticide_type_raw', p.get('pesticide_type'))
    if isinstance(q.get('safety'), dict):
        safety = {k: v for k, v in q['safety'].items() if k not in LABEL_FIELDS}
        safety['newest_label_file'] = newest_label_file(p['safety'])
        q['safety'] = safety
    return q


def label_fields(p):
    return {k: (p.get('safety') or {}).get(k) for k in LABEL_FIELDS}


def product_change_reasons(old, new, changes):
    """Why product records changed: 'product_records' when EPA's own values changed (or a
    record was added or removed), else which derivation or reference file changed them:
    'name_cleaning' (display names only), 'derived_fields', 'label_files' (label link
    review), 'source_references' (saved Greenbook / CDMS links)."""
    before = {p['id']: p for p in old['products']}
    after = {p['id']: p for p in new['products']}
    found = set()
    for c in changes:
        rid = c['registration_number']
        if c['action'] != 'changed' or epa_values(before[rid]) != epa_values(after[rid]):
            found.add('product_records')
            continue
        fields = set(c['fields'])
        if fields & SOURCE_REFERENCE_FIELDS:
            found.add('source_references')
        if 'safety' in fields and label_fields(before[rid]) != label_fields(after[rid]):
            found.add('label_files')
        rest = fields - SOURCE_REFERENCE_FIELDS - {'safety'}
        if rest:
            found.add('name_cleaning' if rest <= DISPLAY_FIELDS else 'derived_fields')
    if 'derived_fields' in found:
        found.discard('name_cleaning')
    order = (
        'product_records',
        'name_cleaning',
        'derived_fields',
        'label_files',
        'source_references',
    )
    return [r for r in order if r in found]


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


def publication_reasons(old, new):
    """Describe why a catalog must be republished, independently of check dates."""
    reasons = []
    if old.get('mode') != new.get('mode'):
        reasons.append('mode')
    if old['meta'].get('automation') != new['meta'].get('automation'):
        reasons.append('automation')
    if meta_text(old) != meta_text(new):
        reasons.append('catalog_metadata')
    if old['meta'].get('audit', {}).get('sha256') != new['meta'].get('audit', {}).get('sha256'):
        reasons.append('epa_workbook')
    reasons += product_change_reasons(old, new, changes_between(old, new))
    # Reviewed references and scope can change independently of source data.
    for key in REFERENCE_KEYS:
        if old.get(key) != new.get(key):
            reasons.append(key)
    for key in ('greenbook', 'cdms'):
        a = copy.deepcopy(old['meta'].get(key, {}))
        b = copy.deepcopy(new['meta'].get(key, {}))
        a.pop('retrieved_on', None)
        b.pop('retrieved_on', None)
        if a != b:
            reasons.append(key + '_metadata')
    return reasons


def needs_publication(old, new):
    return bool(publication_reasons(old, new))


def publication_report(reasons):
    """Do not infer new source data from a publication or registration count alone."""
    if any(k in reasons for k in ('epa_workbook', 'product_records')):
        return 'updated', 'Source data published.'
    if reasons == ['name_cleaning']:
        return 'reference_updated', 'Name display cleaning published; source data unchanged.'
    if any(
        k in reasons
        for k in (
            *REFERENCE_KEYS,
            'name_cleaning',
            'derived_fields',
            'label_files',
            'source_references',
        )
    ):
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


def source_states(args, catalog, checked, success):
    states = {
        'EPA': {
            'state': 'checked' if success else 'update failed; last published data retained',
            'checked_at': checked if success else None,
            'attempted_at': checked,
            'workbook_created': catalog['meta'].get('source_snapshot_date'),
            'source_url': 'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
        }
    }
    for provider in ('Greenbook', 'CDMS'):
        configured = bool(getattr(args, provider.lower(), None))
        states[provider] = {
            'state': ('checked' if success else 'configured; update did not complete')
            if configured
            else 'not configured; saved references only',
            'checked_at': checked if configured and success else None,
            'retrieved_on': catalog['meta'].get(provider.lower(), {}).get('retrieved_on'),
        }
    return states


def run(args):
    output = pathlib.Path(args.output)
    status_path = output.with_name('sync-status.json')
    old = read_json(output)
    if not old or not old.get('products'):
        raise ValueError('An existing validated catalog is required for a scheduled update')
    previous_status = read_json(status_path, {})
    checked = now()
    try:
        # Scheduled URLs must be HTTPS; credentials belong in environment secrets.
        for name in ('greenbook', 'cdms'):
            value = getattr(args, name, None)
            if value:
                source_url(value)
        headers = probe_source()
        if (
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
                workbook=None,
                output=str(staged),
                greenbook=args.greenbook,
                cdms=args.cdms,
                allow_large_change=False,
                require_complete_feeds=True,
                # Registrations that leave scope get an EPA status observation in the audit.
                tracked_registrations=sorted(p['id'] for p in old['products']),
                automation=AUTOMATION,
                run_at=checked,
                download={},
            )
            if refresh(job):
                raise RuntimeError('Source update did not complete')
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
            'sources': source_states(args, candidate, checked, True),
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
    parser.add_argument('--greenbook', default=os.getenv('GREENBOOK_FEED_URL') or None)
    parser.add_argument('--cdms', default=os.getenv('CDMS_FEED_URL') or None)
    return run(parser.parse_args())


if __name__ == '__main__':
    sys.exit(main())
