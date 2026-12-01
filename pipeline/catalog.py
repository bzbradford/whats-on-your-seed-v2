"""Shared catalog helpers: run dates, error redaction, atomic writes and assembly of
the published catalog JSON (reference data: reference.py).
Standard library only. A failed import never replaces the last good catalog.
"""

import copy
import datetime as dt
import os
import pathlib
import re
import tempfile
from zoneinfo import ZoneInfo

from ingredient_types import ingredient_types
from reference import EDUCATION, INGREDIENTS, SCOPE, load_label_specs


def today():
    return dt.datetime.now(ZoneInfo(SCOPE['timezone'])).date().isoformat()


def now():
    return dt.datetime.now(dt.UTC).isoformat()


def redact(message):
    """An error message safe for a public job log: no URLs (they may carry
    credentials), no token-like strings; at most 500 chars."""
    text = str(message)
    text = re.sub(r'[a-zA-Z][a-zA-Z0-9+.-]*://\S+', '[url]', text)
    text = re.sub(r'(?i)\bbearer\s+\S+', 'Bearer [redacted]', text)
    text = re.sub(
        r'(?i)\b(\w*(?:token|key|secret|password))(\s*[=:]\s*)\S+', r'\1\2[redacted]', text
    )
    text = re.sub(r'\b[A-Za-z0-9_\-]{32,}\b', '[redacted]', text)
    return text[:500]


def product_facts(product):
    """Ignore retrieval bookkeeping, but retain all scientific and provider facts."""
    q = copy.deepcopy(product)
    if q:
        for key in (
            'retrieved_at',
            'imported_at',
            'source_snapshot_date',
            'source_row',
            'base_source_row',
        ):
            q.pop(key, None)
        for key in ('greenbook', 'cdms'):
            if q.get(key):
                q[key].pop('retrieved_at', None)
    return q


def _stage(path, text):
    """Write `text` to a new temporary file beside `path` (fsynced); returns its name."""
    path = pathlib.Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.catalog-', dir=path.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as out:
            out.write(text)
            out.flush()
            os.fsync(out.fileno())
    except BaseException:
        os.unlink(tmp)
        raise
    return tmp


def atomic_write(path, text):
    atomic_write_all([(path, text)])


def atomic_write_all(files):
    """Write several files as one step, as far as a filesystem allows: every file is
    staged first (a failure there writes nothing), then each is renamed into place in
    the given order, so the window for a partial publication is a few renames."""
    staged = []
    try:
        for path, text in files:
            staged.append((_stage(path, text), path))
        while staged:
            tmp, path = staged[0]
            os.replace(tmp, path)
            staged.pop(0)
    finally:
        for tmp, _ in staged:
            if os.path.exists(tmp):
                os.unlink(tmp)


def catalog_meta(*, run_at, date_end, audit, downloaded, automation, greenbook, cdms):
    """The published catalog's `meta`, built in one place. `run_at` is the run's one
    timestamp (also each product's `imported_at` and the scheduled job's `checked_at`); `downloaded` says whether the workbook came from EPA (else a local file);
    `automation` is how the catalog is kept current (scheduled_update.AUTOMATION, or
    MANUAL_AUTOMATION for a direct refresh_epa.py run). The scheduled job adds
    `last_update_summary` and `source_updates`."""
    return {
        'last_successful_sync': run_at,
        'source_checked': run_at if downloaded else None,
        'status_date_end': date_end,
        'automation': automation,
        'complete': True,
        'epa': 'EPA workbook imported',
        'greenbook': greenbook,
        'cdms': cdms,
        'coverage_note': 'All matching Active registrations in this complete workbook, except'
        ' products with an ingredient the catalog scope excludes ('
        + ', '.join(SCOPE['excluded_ingredient_names'])
        + '). This is not a claim of current EPA website parity.',
        'imported_at': run_at,
        'source_snapshot_date': (audit.get('workbook_created_at') or '')[:10] or None,
        'source_acquisition': 'Official EPA download'
        if downloaded
        else 'User-supplied EPA workbook',
        'complete_for_uploaded_workbook': True,
        'audit': audit,
    }


def publish(previous, products, meta, allow_large_change=False, mode='live'):
    """Assemble the public catalog around `meta` (catalog_meta()). `previous` is the
    currently published catalog (or None); the loss guard compares against it."""
    if not products:
        raise ValueError('No publishable products; keeping last good snapshot')
    oldids = {p['id'] for p in (previous or {}).get('products', [])}
    newids = {p['id'] for p in products}
    if oldids and len(oldids - newids) / len(oldids) > 0.30 and not allow_large_change:
        raise ValueError(
            'More than 30% of existing registrations would disappear; review source then use --allow-large-change'
        )
    return {
        'mode': mode,
        'scope': SCOPE,
        'ingredient_reference': INGREDIENTS,
        # Every ingredient named by a product: its type (ingredient_types.py), keyed by
        # the normalised EPA name like ingredient_reference.
        'ingredient_types': ingredient_types(a['name'] for p in products for a in p['ingredients']),
        'education': EDUCATION,
        'label_specs': load_label_specs(),
        'products': products,
        'meta': meta,
    }
