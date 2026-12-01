"""Import an EPA workbook (local file or the official APPRIL download) into the catalog.
Failure leaves the published catalog unchanged. For unattended updates use
scheduled_update.py, which stages and validates through this module.
"""

import argparse
import copy
import json
import os
import pathlib
import re
import sys
import tempfile
import urllib.request

from appril_workbook import SOURCE_URL, read_workbook
from catalog import ROOT, atomic_write_all, enrich, now, publish, read_feed, redact, today


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError('EPA download redirected; review the official download URL')


USER_AGENT = 'CPN-Seed-Treatment-Catalog/1.0'


def probe_source(timeout=30):
    """Return EPA's identifying headers for the workbook, or None if unavailable.

    A None result means "unknown", so the caller downloads the workbook anyway.
    """
    request = urllib.request.Request(SOURCE_URL, method='HEAD', headers={'User-Agent': USER_AGENT})
    try:
        with urllib.request.build_opener(_NoRedirect).open(request, timeout=timeout) as r:
            headers = {
                'etag': r.headers.get('ETag'),
                'last_modified': r.headers.get('Last-Modified'),
                'content_length': r.headers.get('Content-Length'),
            }
    except Exception as exc:
        print(
            'EPA header check failed (' + type(exc).__name__ + '); will download.', file=sys.stderr
        )
        return None
    return headers if any(headers.values()) else None


def download_workbook(destination):
    """Download the workbook; returns what was received (bytes and the response's
    identifying headers) so the caller can match it to its HEAD check."""
    # Never send source-feed credentials to EPA. Reject unexpected redirects.
    request = urllib.request.Request(
        SOURCE_URL,
        headers={
            'User-Agent': USER_AGENT,
            'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
    )
    with (
        urllib.request.build_opener(_NoRedirect).open(request, timeout=90) as r,
        open(destination, 'wb') as out,
    ):
        total = 0
        while chunk := r.read(1024 * 1024):
            total += len(chunk)
            if total > 300 * 1024 * 1024:
                raise ValueError('EPA workbook exceeds 300 MiB download limit')
            out.write(chunk)
        received = {
            'bytes': total,
            'etag': r.headers.get('ETag'),
            'last_modified': r.headers.get('Last-Modified'),
        }
    if total < 1000:
        raise ValueError('EPA workbook response is too small')
    return received


SOURCE_REFERENCES = ROOT / 'reference/source-references.json'
_DATE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
_REGNO = re.compile(r'^\d+-\d+(?:-\d+)?$')
_PROVIDER_URLS = {'greenbook': 'https://www.greenbook.net/', 'cdms': 'https://www.cdms.net/'}


def load_source_references(path=None):
    """Reviewed Greenbook/CDMS links by registration number, checked for shape.

    {"<reg no>": {"greenbook": {name, source_url, retrieved_at, source_updated, warnings},
                  "cdms": {source_url, retrieved_at, source_updated, documents, warnings}}}
    """
    path = pathlib.Path(path or SOURCE_REFERENCES)
    if not path.exists():
        return {}
    refs = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(refs, dict):
        raise ValueError('source-references.json must be an object keyed by registration number')
    for rid, entry in refs.items():
        where = 'source-references.json ' + rid
        if not _REGNO.match(rid) or not isinstance(entry, dict) or not entry:
            raise ValueError(where + ': expected a registration number and a nonempty object')
        if set(entry) - set(_PROVIDER_URLS):
            raise ValueError(where + ': only greenbook and cdms entries are allowed')
        for key, link in entry.items():
            if not isinstance(link, dict):
                raise ValueError(where + ' ' + key + ': expected an object')
            if not str(link.get('source_url', '')).startswith(_PROVIDER_URLS[key]):
                raise ValueError(
                    where + ' ' + key + ': source_url must be on ' + _PROVIDER_URLS[key]
                )
            if not _DATE.match(str(link.get('retrieved_at', ''))):
                raise ValueError(where + ' ' + key + ': retrieved_at must be YYYY-MM-DD')
            updated = link.get('source_updated')
            if updated is not None and not _DATE.match(str(updated)):
                raise ValueError(where + ' ' + key + ': source_updated must be YYYY-MM-DD or null')
            if not isinstance(link.get('warnings', []), list):
                raise ValueError(where + ' ' + key + ': warnings must be a list')
            if key == 'greenbook' and not str(link.get('name', '')).strip():
                raise ValueError(where + ' greenbook: name is required')
            if key == 'cdms':
                docs = link.get('documents', [])
                if not isinstance(docs, list) or not all(
                    isinstance(d, dict) and str(d.get('url', '')).startswith(_PROVIDER_URLS['cdms'])
                    for d in docs
                ):
                    raise ValueError(where + ' cdms: documents must be CDMS links')
    return refs


def reference_links(products, path=None):
    """Attach the reviewed Greenbook/CDMS links from reference/source-references.json.

    The file is the only source (its `retrieved_at` dates are the observation dates), so
    corrections and removals there apply on the next run. Entries for registrations not
    in the catalog are not published; they are returned as `stale` for the run summary.
    """
    refs = load_source_references(path)
    counts = {'Greenbook': 0, 'CDMS': 0}
    ids = set()
    for p in products:
        ids.add(p['id'])
        entry = refs.get(p['id'], {})
        for provider in ('Greenbook', 'CDMS'):
            key = provider.lower()
            if entry.get(key):
                p[key] = copy.deepcopy(entry[key])
                p[key]['state'] = 'Saved reference; not automatically refreshed'
                counts[provider] += 1
    counts['stale'] = sorted(set(refs) - ids)
    return counts


def publish_workbook(products, audit, args, downloaded=False):
    date_end = audit['status_date_end']
    checked = now() if downloaded else None
    previous = (
        json.loads(pathlib.Path(args.output).read_text(encoding='utf-8'))
        if pathlib.Path(args.output).exists()
        else None
    )
    refs = reference_links(products)
    if refs['stale']:
        print(
            'Saved Greenbook/CDMS references for registrations not in the catalog (not published): '
            + ', '.join(refs['stale']),
            file=sys.stderr,
        )
    gb_status = {'state': 'Saved references only; no live feed', 'matched': refs['Greenbook']}
    cdms_status = {'state': 'Saved references only; no live feed', 'matched': refs['CDMS']}
    for provider in ('Greenbook', 'CDMS'):
        location = getattr(args, provider.lower(), None)
        if not location:
            continue
        feed = read_feed(location, os.getenv(provider.upper() + '_FEED_TOKEN'))
        if getattr(args, 'require_complete_feeds', False) and (
            feed.get('complete') is not True or not feed.get('products')
        ):
            raise ValueError(
                provider
                + ' scheduled feed must be a complete, nonempty export; partial pages cannot be published'
            )
        products, status = enrich(products, feed, date_end, provider)
        if provider == 'Greenbook':
            gb_status = status
        else:
            cdms_status = status
    metadata = {
        'source_checked': checked,
        'last_successful_sync': now(),
        'imported_at': now(),
        'source_snapshot_date': (audit.get('workbook_created_at') or '')[:10] or None,
        'source_acquisition': 'Official EPA download'
        if downloaded
        else 'User-supplied EPA workbook',
        'epa': 'EPA workbook imported',
        'automation': 'Host updater; scheduler activation required',
        'complete': True,
        'complete_for_uploaded_workbook': True,
        'audit': audit,
        'coverage_note': 'All matching Active registrations in this complete workbook, after the requested deltamethrin exclusion. This is not a claim of current EPA website parity.',
    }
    if previous:
        prevdate = previous.get('meta', {}).get('source_snapshot_date')
        newdate = metadata['source_snapshot_date']
        if prevdate and (not newdate or newdate < prevdate):
            raise ValueError('Older or undated EPA workbook would replace newer source data')
    if getattr(args, 'automation', None):
        metadata['automation'] = args.automation
    public = publish(
        previous,
        products,
        date_end,
        gb_status,
        getattr(args, 'allow_large_change', False),
        cdms_status,
        metadata,
        'live' if downloaded else 'snapshot',
    )
    atomic_write_all(
        [
            (
                pathlib.Path(args.output).with_name('epa-import-audit.json'),
                json.dumps(audit, ensure_ascii=False, indent=2),
            ),
            (args.output, json.dumps(public, ensure_ascii=False)),
        ]
    )
    return public


def run(args):
    try:
        if args.workbook:
            products, audit = read_workbook(
                args.workbook, today(), True, getattr(args, 'tracked_registrations', ())
            )
        else:
            private = ROOT / 'private'
            private.mkdir(exist_ok=True)
            with tempfile.TemporaryDirectory(prefix='epa-download-', dir=private) as d:
                file = pathlib.Path(d) / 'apprildatadump_public.xlsx'
                received = download_workbook(file)
                # The scheduled job matches the download to its HEAD check.
                if isinstance(getattr(args, 'download', None), dict):
                    args.download.update(received)
                products, audit = read_workbook(
                    file, today(), True, getattr(args, 'tracked_registrations', ())
                )
        result = publish_workbook(products, audit, args, not bool(args.workbook))
        print(
            json.dumps(
                {
                    'outcome': 'success',
                    'products': len(result['products']),
                    'excluded': len(audit['excluded_records']),
                    'workbook_created_at': audit['workbook_created_at'],
                    'live_download': not bool(args.workbook),
                }
            )
        )
        return 0
    except Exception as exc:
        print(
            'EPA update failed; the last published catalog is unchanged: ' + redact(exc),
            file=sys.stderr,
        )
        return 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        '--workbook', help='Read this local EPA XLSX instead of downloading the official workbook'
    )
    parser.add_argument('--greenbook', default=os.getenv('GREENBOOK_FEED_URL'))
    parser.add_argument('--cdms', default=os.getenv('CDMS_FEED_URL'))
    parser.add_argument('--output', default=str(ROOT.parent / 'public/data/catalog.json'))
    parser.add_argument('--allow-large-change', action='store_true')
    return run(parser.parse_args())


if __name__ == '__main__':
    sys.exit(main())
