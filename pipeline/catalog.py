"""Shared catalog helpers: run dates, provider-feed enrichment, error redaction, atomic
writes and assembly of the published catalog JSON (reference data: reference.py).
Standard library only. A failed import never replaces the last good catalog.
"""

import copy
import datetime as dt
import json
import os
import pathlib
import re
import tempfile
from zoneinfo import ZoneInfo

from fetch import FEED_MAX_BYTES, open_url, read_capped
from ingredient_types import ingredient_types
from reference import (
    EDUCATION,
    INGREDIENTS,
    SCOPE,
    load_label_specs,
    norm,
    regno,
    source_url,
    valid_date,
)


def today():
    return dt.datetime.now(ZoneInfo(SCOPE['timezone'])).date().isoformat()


def now():
    return dt.datetime.now(dt.UTC).isoformat()


SECRET_ENV = ('GREENBOOK_FEED_TOKEN', 'CDMS_FEED_TOKEN', 'GREENBOOK_FEED_URL', 'CDMS_FEED_URL')


def redact(message):
    """An error message safe for a public job log: no URLs (feed endpoints may carry
    credentials), no configured secrets, no long token-like strings; at most 500 chars."""
    text = str(message)
    for name in SECRET_ENV:
        value = os.getenv(name)
        if value:
            text = text.replace(value, '[redacted]')
    text = re.sub(r'[a-zA-Z][a-zA-Z0-9+.-]*://\S+', '[url]', text)
    text = re.sub(r'(?i)\bbearer\s+\S+', 'Bearer [redacted]', text)
    text = re.sub(
        r'(?i)\b(\w*(?:token|key|secret|password))(\s*[=:]\s*)\S+', r'\1\2[redacted]', text
    )
    text = re.sub(r'\b[A-Za-z0-9_\-]{32,}\b', '[redacted]', text)
    return text[:500]


def download(url, token=None):
    source_url(url)
    headers = {'Accept': 'application/json, text/plain, application/zip'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    # open_url never follows a redirect, so a feed token can't reach another host.
    with open_url(
        url,
        headers=headers,
        redirect_message='Feed redirect rejected; configure the final HTTPS endpoint',
    ) as r:
        return read_capped(r, FEED_MAX_BYTES, 'Feed')


def read_feed(location, token=None):
    if location.startswith('https://'):
        raw = download(location, token)
    else:
        path = pathlib.Path(location)
        if path.stat().st_size > FEED_MAX_BYTES:
            raise ValueError('Feed is too large')
        raw = path.read_bytes()
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError('Feed must be a JSON object')
    return data


def enrich(products, feed, date_end, provider='Greenbook'):
    """Join by FULL registration number. EPA facts win; conflicts remain visible."""
    if provider not in ('Greenbook', 'CDMS'):
        raise ValueError('Unsupported enrichment provider')
    key = provider.lower()
    hosts = (
        {'www.greenbook.net', 'greenbook.net'}
        if provider == 'Greenbook'
        else {'www.cdms.net', 'cdms.net', 'www.telus.com'}
    )
    if not feed:
        return products, {'state': 'Not connected', 'matched': 0, 'unmatched': 0}
    if feed.get('schema_version') != 1 or feed.get('source') != provider:
        raise ValueError('Expected normalized ' + provider + ' schema v1')
    retrieved = valid_date(feed.get('retrieved_on'))
    if (
        retrieved > date_end
        or (dt.date.fromisoformat(date_end) - dt.date.fromisoformat(retrieved)).days > 7
    ):
        raise ValueError(provider + ' enrichment is older than seven days or future dated')
    entries = feed.get('products')
    if not isinstance(entries, list):
        raise ValueError('Invalid ' + provider + ' products array')
    byreg = {}
    for g in entries:
        r = regno(g.get('registration_number'))
        if r in byreg:
            raise ValueError('Duplicate ' + provider + ' registration requires review: ' + r)
        source_url(g.get('source_url'), hosts)
        for doc in g.get('documents', []):
            if doc.get('type') not in ('specimen_label', 'supplemental_label', 'sds'):
                raise ValueError('Invalid document type')
            source_url(doc.get('url'), hosts)
            if doc.get('date'):
                valid_date(doc['date'])
                if doc['date'] > date_end:
                    raise ValueError('Future document date')
        if g.get('source_updated'):
            valid_date(g['source_updated'])
            if g['source_updated'] > date_end:
                raise ValueError('Future provider source date')
        byreg[r] = g
    matched = 0
    for p in products:
        g = byreg.get(p['id'])
        if not g:
            continue
        previous_updated = (p.get(key) or {}).get('source_updated')
        if previous_updated and g.get('source_updated') and g['source_updated'] < previous_updated:
            raise ValueError(provider + ' source revision is older than the published reference')
        matched += 1
        warnings = []
        gi = g.get('ingredients', [])
        if provider == 'CDMS' and g.get('ingredient_basis') != 'label':
            gi = []
            warnings.append(
                'CDMS label formulation not supplied; SDS composition is not a complete active ingredient list'
            )
        if not gi:
            warnings.append(provider + ' ingredients not supplied')
        else:
            epa_set = {norm(x['name']) for x in p['ingredients']}
            gb_set = {norm(x['name']) for x in gi}
            if epa_set != gb_set:
                warnings.append('Source ingredient lists differ; EPA formulation displayed')
            ep = {norm(x['name']): x.get('percent') for x in p['ingredients']}
            if any(
                x.get('percent') is not None
                and ep.get(norm(x['name'])) is not None
                and abs(float(x['percent']) - float(ep[norm(x['name'])])) > 0.01
                for x in gi
                if norm(x['name']) in ep
            ):
                warnings.append('Source ingredient percentages differ; EPA values displayed')
        if g.get('status') and g['status'] != 'Active Registration':
            warnings.append(provider + ' status differs; check current label')
        p[key] = {k: g.get(k) for k in ('name', 'source_url', 'source_updated')}
        p[key]['documents'] = g.get('documents', [])
        p[key].update(retrieved_at=retrieved, warnings=warnings)
    return products, {
        'state': 'Connected',
        'retrieved_on': retrieved,
        'matched': matched,
        'unmatched': len(byreg) - matched,
    }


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
