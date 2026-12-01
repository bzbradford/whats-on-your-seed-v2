"""Import an EPA workbook (local file or the official APPRIL download) into the catalog.
Failure leaves the published catalog unchanged. For unattended updates use
scheduled_update.py, which stages and validates through this module.
"""

import argparse
import copy
import json
import os
import pathlib
import sys
import tempfile

from appril_workbook import SOURCE_URL, read_workbook
from catalog import atomic_write_all, catalog_meta, enrich, now, publish, read_feed, redact, today
from fetch import WORKBOOK_MAX_BYTES, open_url, read_capped
from reference import ROOT, load_source_references

# A direct run of this script (a local workbook or a one-off download) is not scheduled.
MANUAL_AUTOMATION = 'Manual import with refresh_epa.py; not scheduled'
EPA_REDIRECT = 'EPA download redirected; review the official download URL'


def probe_source(timeout=30):
    """Return EPA's identifying headers for the workbook, or None if unavailable.

    A None result means "unknown", so the caller downloads the workbook anyway.
    """
    try:
        with open_url(
            SOURCE_URL, method='HEAD', timeout=timeout, redirect_message=EPA_REDIRECT
        ) as r:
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
    accept = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    with (
        open_url(SOURCE_URL, headers={'Accept': accept}, redirect_message=EPA_REDIRECT) as r,
        open(destination, 'wb') as out,
    ):
        total = read_capped(r, WORKBOOK_MAX_BYTES, 'EPA workbook', out)
        received = {
            'bytes': total,
            'etag': r.headers.get('ETag'),
            'last_modified': r.headers.get('Last-Modified'),
        }
    if total < 1000:
        raise ValueError('EPA workbook response is too small')
    return received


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


def publish_workbook(products, audit, args, downloaded=False, run_at=None):
    date_end = audit['status_date_end']
    run_at = run_at or now()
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
    meta = catalog_meta(
        run_at=run_at,
        date_end=date_end,
        audit=audit,
        downloaded=downloaded,
        automation=getattr(args, 'automation', None) or MANUAL_AUTOMATION,
        greenbook=gb_status,
        cdms=cdms_status,
    )
    if previous:
        prevdate = previous.get('meta', {}).get('source_snapshot_date')
        newdate = meta['source_snapshot_date']
        if prevdate and (not newdate or newdate < prevdate):
            raise ValueError('Older or undated EPA workbook would replace newer source data')
    public = publish(
        previous,
        products,
        meta,
        getattr(args, 'allow_large_change', False),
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
    # One timestamp per run: the scheduled job passes the time it checked EPA.
    run_at = getattr(args, 'run_at', None) or now()
    try:
        if args.workbook:
            products, audit = read_workbook(
                args.workbook, today(), True, getattr(args, 'tracked_registrations', ()), run_at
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
                    file, today(), True, getattr(args, 'tracked_registrations', ()), run_at
                )
        result = publish_workbook(products, audit, args, not bool(args.workbook), run_at)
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
