"""Safety-critical scheduled publication checks; never contact source websites."""

import copy
import gzip
import io
import json
import pathlib
import re
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from test_workbook import fixture, record

from appril_workbook import read_workbook
from catalog import enrich, today
from reference import ROOT
from refresh_epa import publish_workbook
from scheduled_update import (
    changes_between,
    needs_publication,
    publication_reasons,
    publication_report,
    run,
)


class ScheduledTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.temp.name)
        self.out = self.root / 'public/catalog.json'
        self.out.parent.mkdir()
        self.catalog = json.loads(
            gzip.decompress((ROOT / 'tests/fixtures/catalog-2026-10-19.json.gz').read_bytes())
        )
        self.catalog['mode'] = 'live'
        self.out.write_text(json.dumps(self.catalog))
        self.args = SimpleNamespace(output=str(self.out), greenbook=None, cdms=None, force=False)
        # Never contact EPA from tests. None means "headers unknown": always download.
        self.probe = patch('scheduled_update.probe_source', return_value=None)
        self.probe_mock = self.probe.start()

    def tearDown(self):
        self.probe.stop()
        self.temp.cleanup()

    def status(self):
        return json.loads(self.out.with_name('sync-status.json').read_text())

    def fake_refresh(self, job):
        pathlib.Path(job.output).write_text(json.dumps(self.candidate))
        return 0

    def test_dates_alone_are_not_product_changes(self):
        new = copy.deepcopy(self.catalog)
        for p in new['products']:
            p['imported_at'] = '2099-01-01'
            p['source_row'] = 1
            if p.get('cdms'):
                p['cdms']['retrieved_at'] = '2099-01-01'
        self.assertEqual(changes_between(self.catalog, new), [])
        self.assertFalse(needs_publication(self.catalog, new))

    def test_exact_identity_and_changed_fields_are_reported(self):
        new = copy.deepcopy(self.catalog)
        deleted = new['products'].pop()
        new['products'][0]['safety']['signal_word'] = 'CHANGED FIXTURE'
        extra = copy.deepcopy(new['products'][0])
        extra['id'] = extra['registration_number'] = '999999-99999'
        new['products'].append(extra)
        changes = {x['registration_number']: x for x in changes_between(self.catalog, new)}
        self.assertEqual(changes[deleted['id']]['action'], 'removed')
        self.assertEqual(changes[extra['id']]['action'], 'added')
        self.assertIn('safety', changes[new['products'][0]['id']]['fields'])

    def test_unchanged_check_writes_nothing(self):
        self.candidate = copy.deepcopy(self.catalog)
        before = self.out.read_bytes()
        with patch('scheduled_update.refresh', side_effect=self.fake_refresh):
            self.assertEqual(run(self.args), 0)
        self.assertEqual(before, self.out.read_bytes())
        self.assertEqual(sorted(x.name for x in self.out.parent.iterdir()), ['catalog.json'])

    def test_matching_source_headers_skip_the_download(self):
        headers = {'etag': '"abc"', 'last_modified': 'Tue, 22 Sep 2026', 'content_length': '1'}
        self.out.with_name('sync-status.json').write_text(json.dumps({'source_headers': headers}))
        self.probe_mock.return_value = dict(headers)
        before = self.out.parent / 'sync-status.json'
        before_bytes = before.read_bytes()
        with patch('scheduled_update.refresh') as refresh:
            self.assertEqual(run(self.args), 0)
            refresh.assert_not_called()
        self.assertEqual(before.read_bytes(), before_bytes)

    def test_force_downloads_despite_matching_headers(self):
        headers = {'etag': '"abc"', 'last_modified': None, 'content_length': None}
        self.out.with_name('sync-status.json').write_text(json.dumps({'source_headers': headers}))
        self.probe_mock.return_value = dict(headers)
        self.args.force = True
        self.candidate = copy.deepcopy(self.catalog)
        with patch('scheduled_update.refresh', side_effect=self.fake_refresh) as refresh:
            self.assertEqual(run(self.args), 0)
            refresh.assert_called_once()

    def test_reuploaded_identical_workbook_records_headers_only(self):
        self.out.with_name('sync-status.json').write_text(
            json.dumps({'outcome': 'updated', 'source_headers': {'etag': '"old"'}})
        )
        self.probe_mock.return_value = {'etag': '"new"'}
        self.candidate = copy.deepcopy(self.catalog)
        before = self.out.read_bytes()
        with patch('scheduled_update.refresh', side_effect=self.fake_refresh):
            self.assertEqual(run(self.args), 0)
        self.assertEqual(before, self.out.read_bytes())
        self.assertEqual(self.status(), {'outcome': 'updated', 'source_headers': {'etag': '"new"'}})
        self.assertFalse(self.out.with_name('update-history.json').exists())

    def test_published_status_records_source_headers(self):
        self.probe_mock.return_value = {'etag': '"v2"'}
        self.candidate = copy.deepcopy(self.catalog)
        self.candidate['products'][0]['name'] += ' revised'
        with patch('scheduled_update.refresh', side_effect=self.fake_refresh):
            self.assertEqual(run(self.args), 0)
        self.assertEqual(self.status()['source_headers'], {'etag': '"v2"'})

    def test_saved_reference_revision_publishes_without_claiming_epa_data(self):
        """source-references.json: a revised saved CDMS link is reference data."""
        self.candidate = copy.deepcopy(self.catalog)
        p = next(p for p in self.candidate['products'] if p.get('cdms'))
        p['cdms']['source_updated'] = '2026-10-19'
        with patch('scheduled_update.refresh', side_effect=self.fake_refresh):
            self.assertEqual(run(self.args), 0)
        history = json.loads(self.out.with_name('update-history.json').read_text())
        self.assertIn('cdms', history['updates'][0]['records'][0]['fields'])
        status = json.loads(self.out.with_name('sync-status.json').read_text())
        self.assertEqual(status['outcome'], 'reference_updated')
        self.assertEqual(status['publication_reasons'], ['source_references'])
        self.assertEqual(
            status['message'], 'Reference or scope changes published; source data unchanged.'
        )

    def test_label_file_review_is_reference_data(self):
        """label-files.json: marking the newest file supplemental-only moves the link to the
        newest full label; EPA's file list is unchanged."""
        self.candidate = copy.deepcopy(self.catalog)
        p = next(x for x in self.candidate['products'] if x['safety'].get('label_url'))
        newest = {'url': p['safety']['label_url'], 'date': p['safety']['label_date']}
        p['safety']['label_url'] = newest['url'].replace('.pdf', '-older.pdf')
        p['safety']['label_date'] = '2001-01-01'
        p['safety']['label_basis'] = 'Latest full label; supplemental listed separately'
        p['safety']['supplemental_labels'] = [dict(newest, description='Supplemental')]
        self.assertEqual(publication_reasons(self.catalog, self.candidate), ['label_files'])
        status = self.run_candidate()
        self.assertEqual(status['outcome'], 'reference_updated')
        # EPA listing a newer label file is a source change.
        published = json.loads(self.out.read_text())
        relabelled = copy.deepcopy(published)
        q = next(x for x in relabelled['products'] if x['safety'].get('label_url'))
        q['safety']['label_url'] = q['safety']['label_url'].replace('.pdf', '-newer.pdf')
        q['safety']['label_date'] = '2099-01-01'
        self.assertEqual(publication_reasons(published, relabelled), ['product_records'])

    def test_reference_purposes_are_derived_not_epa_data(self):
        """ingredients.json: purposes that fall back to the reviewed ingredient reference
        (EPA lists no pest category) and their basis are derived fields."""
        self.candidate = copy.deepcopy(self.catalog)
        p = next(x for x in self.candidate['products'] if not x.get('pest_categories'))
        p['purposes'] = ['Herbicide']
        p['purpose_basis'] = 'Reviewed ingredient reference; EPA lists no pest category'
        self.assertEqual(publication_reasons(self.catalog, self.candidate), ['derived_fields'])
        self.assertEqual(self.run_candidate()['outcome'], 'reference_updated')
        # EPA's own pest categories changing is a source change.
        published = json.loads(self.out.read_text())
        recategorised = copy.deepcopy(published)
        recategorised['products'][0]['pest_categories'] = ['Nematicide']
        self.assertEqual(publication_reasons(published, recategorised), ['product_records'])

    def test_failed_refresh_writes_nothing(self):
        status_path = self.out.with_name('sync-status.json')
        status_path.write_text(json.dumps({'checked_at': '2026-10-01'}))
        before = self.out.read_bytes(), status_path.read_bytes()
        with patch('scheduled_update.refresh', return_value=1):
            self.assertEqual(run(self.args), 1)
        self.assertEqual(before, (self.out.read_bytes(), status_path.read_bytes()))

    def run_candidate(self):
        with (
            patch('scheduled_update.refresh', side_effect=self.fake_refresh),
            patch('scheduled_update.now', return_value='2026-10-30T14:40:00+00:00'),
        ):
            self.assertEqual(run(self.args), 0)
        return json.loads(self.out.with_name('sync-status.json').read_text())

    def test_changed_meta_text_republishes_as_metadata(self):
        self.candidate = copy.deepcopy(self.catalog)
        self.candidate['meta']['coverage_note'] = 'Reworded'
        self.candidate['meta']['imported_at'] = '2026-10-30T14:41:00+00:00'
        self.candidate['meta']['status_date_end'] = '2099-01-01'
        self.assertEqual(publication_reasons(self.catalog, self.candidate), ['catalog_metadata'])
        status = self.run_candidate()
        self.assertEqual(status['outcome'], 'metadata_updated')
        self.assertEqual(json.loads(self.out.read_text())['meta']['coverage_note'], 'Reworded')

    def test_automation_only_publication_preserves_check_and_publication_dates(self):
        self.candidate = copy.deepcopy(self.catalog)
        self.candidate['meta']['automation'] = 'Changed scheduler metadata'
        self.candidate['meta']['imported_at'] = '2026-10-30T14:41:00+00:00'
        self.assertEqual(publication_reasons(self.catalog, self.candidate), ['automation'])
        status = self.run_candidate()
        self.assertEqual(status['state'], 'success')
        self.assertEqual(status['outcome'], 'metadata_updated')
        self.assertEqual(status['message'], 'Catalog metadata published; source data unchanged.')
        self.assertEqual(status['publication_reasons'], ['automation'])
        self.assertEqual(status['changes'], dict(added=0, changed=0, removed=0))
        self.assertEqual(status['checked_at'], '2026-10-30T14:40:00+00:00')
        self.assertEqual(status['sources']['EPA']['checked_at'], status['checked_at'])
        self.assertEqual(status['last_publication_at'], '2026-10-30T14:41:00+00:00')
        published = json.loads(self.out.read_text())
        self.assertEqual(published['meta']['automation'], 'Changed scheduler metadata')
        self.assertEqual(published['products'], self.catalog['products'])
        history = json.loads(self.out.with_name('update-history.json').read_text())
        entry = history['updates'][0]
        for key in ('outcome', 'publication_reasons', 'message', 'checked_at'):
            self.assertEqual(entry[key], status[key])
        self.assertEqual(entry['published_at'], status['last_publication_at'])
        self.assertEqual(entry['records'], [])
        # Subsequent identical or failed retrievals change no published file.
        published_files = {f.name: f.read_bytes() for f in self.out.parent.iterdir()}
        self.candidate = copy.deepcopy(published)
        self.candidate['meta']['imported_at'] = '2026-10-31T14:41:00+00:00'
        with (
            patch('scheduled_update.refresh', side_effect=self.fake_refresh),
            patch('scheduled_update.now', return_value='2026-10-31T14:40:00+00:00'),
        ):
            self.assertEqual(run(self.args), 0)
        with patch('scheduled_update.refresh', return_value=1):
            self.assertEqual(run(self.args), 1)
        self.assertEqual(
            {f.name: f.read_bytes() for f in self.out.parent.iterdir()}, published_files
        )

    def test_changed_workbook_without_registration_changes_is_source_publication(self):
        self.candidate = copy.deepcopy(self.catalog)
        self.candidate['meta']['audit']['sha256'] = 'a' * 64
        status = self.run_candidate()
        self.assertEqual(status['outcome'], 'updated')
        self.assertEqual(status['publication_reasons'], ['epa_workbook'])
        self.assertEqual(status['message'], 'Source data published.')
        self.assertEqual(status['changes'], dict(added=0, changed=0, removed=0))

    def test_source_change_takes_precedence_over_automation_change(self):
        self.candidate = copy.deepcopy(self.catalog)
        self.candidate['meta']['automation'] = 'Changed scheduler metadata'
        self.candidate['products'][0]['name'] += ' revised'
        status = self.run_candidate()
        self.assertEqual(status['outcome'], 'updated')
        self.assertEqual(status['publication_reasons'], ['automation', 'product_records'])
        self.assertEqual(status['changes']['changed'], 1)
        self.assertEqual(status['message'], 'Source data published.')

    def test_reference_publication_does_not_claim_new_source_data(self):
        for key in ('scope', 'ingredient_reference', 'education', 'label_specs'):
            with self.subTest(key=key):
                self.out.write_text(json.dumps(self.catalog))
                self.candidate = copy.deepcopy(self.catalog)
                self.candidate[key]['test_revision'] = 'reviewed update'
                status = self.run_candidate()
                self.assertEqual(status['outcome'], 'reference_updated')
                self.assertEqual(status['publication_reasons'], [key])
                self.assertEqual(
                    status['message'],
                    'Reference or scope changes published; source data unchanged.',
                )

    def test_name_cleaning_is_not_new_source_data(self):
        self.candidate = copy.deepcopy(self.catalog)
        self.catalog['products'][0]['registrant'] = 'Not supplied'
        self.out.write_text(json.dumps(self.catalog))
        self.candidate = copy.deepcopy(self.catalog)
        for p in self.candidate['products']:
            p['name_raw'], p['registrant_raw'] = p['name'], p['registrant']
            p['name'], p['registrant'] = p['name'].upper(), p['registrant'].upper()
        # A blank EPA registrant: published as "Not supplied" before cleaning, '' raw now.
        self.candidate['products'][0]['registrant_raw'] = ''
        self.assertEqual(publication_reasons(self.catalog, self.candidate), ['name_cleaning'])
        status = self.run_candidate()
        self.assertEqual(status['outcome'], 'reference_updated')
        self.assertEqual(status['publication_reasons'], ['name_cleaning'])
        self.assertEqual(
            status['message'], 'Name display cleaning published; source data unchanged.'
        )
        self.assertEqual(status['changes']['changed'], len(self.catalog['products']))
        # EPA renaming a product is a source change, cleaned or not.
        published = json.loads(self.out.read_text())
        renamed = copy.deepcopy(published)
        renamed['products'][0]['name_raw'] += ' revised'
        self.assertEqual(publication_reasons(published, renamed), ['product_records'])
        recased = copy.deepcopy(published)
        recased['products'][0]['registrant'] = 'Reviewed display name'
        self.assertEqual(publication_reasons(published, recased), ['name_cleaning'])

    def test_inherited_pesticide_type_is_not_new_source_data(self):
        self.candidate = copy.deepcopy(self.catalog)
        p = next(x for x in self.candidate['products'] if x['record_type'] == 'DP')
        p['pesticide_type_raw'] = p['pesticide_type']
        p['pesticide_type'] = 'Plant-Incorp. Protectant'
        p['notes'] += ' Pesticide type: inherited.'
        first = self.candidate['products'][0]
        first['name_raw'], first['name'] = first['name'], first['name'] + ' (display)'
        self.assertEqual(publication_reasons(self.catalog, self.candidate), ['derived_fields'])
        status = self.run_candidate()
        self.assertEqual(status['outcome'], 'reference_updated')
        self.assertEqual(status['publication_reasons'], ['derived_fields'])
        # EPA changing its own value is a source change, inherited or not.
        published = json.loads(self.out.read_text())
        retyped = copy.deepcopy(published)
        q = next(x for x in retyped['products'] if x.get('pesticide_type_raw'))
        q['pesticide_type_raw'] = 'Microbial'
        self.assertEqual(publication_reasons(published, retyped), ['product_records'])
        plain = copy.deepcopy(published)
        q = next(x for x in plain['products'] if 'pesticide_type_raw' not in x)
        q['pesticide_type'] = 'Microbial'
        self.assertEqual(publication_reasons(published, plain), ['product_records'])

    def test_ingredient_types_are_reference_data(self):
        self.candidate = copy.deepcopy(self.catalog)
        self.candidate['ingredient_types'] = {'x': {'type': 'Microbial', 'basis': 'test'}}
        self.assertEqual(publication_reasons(self.catalog, self.candidate), ['ingredient_types'])
        self.assertEqual(
            publication_report(['ingredient_types'])[0],
            'reference_updated',
        )

    def test_mode_and_provider_bookkeeping_are_metadata_publications(self):
        for key in ('mode', 'greenbook', 'cdms'):
            with self.subTest(key=key):
                self.out.write_text(json.dumps(self.catalog))
                self.candidate = copy.deepcopy(self.catalog)
                if key == 'mode':
                    self.candidate['mode'] = 'snapshot'
                else:
                    self.candidate['meta'][key]['state'] = 'Connection metadata changed'
                status = self.run_candidate()
                self.assertEqual(status['outcome'], 'metadata_updated')
                self.assertEqual(
                    status['publication_reasons'], [key if key == 'mode' else key + '_metadata']
                )

    def test_fresh_runner_baseline_blocks_excessive_removals(self):
        path = self.root / 'epa.xlsx'
        fixture(path, [record()])
        products, audit = read_workbook(path, '2026-10-19')
        args = SimpleNamespace(output=str(self.out))
        before = self.out.read_bytes()
        with self.assertRaisesRegex(ValueError, '30%'):
            publish_workbook(products, audit, args)
        self.assertEqual(before, self.out.read_bytes())

    def test_fresh_runner_baseline_blocks_older_workbook(self):
        path = self.root / 'epa.xlsx'
        fixture(path, [record()], created='2020-01-01T00:00:00Z')
        products, audit = read_workbook(path, '2026-10-19')
        args = SimpleNamespace(output=str(self.out))
        with self.assertRaisesRegex(ValueError, 'Older'):
            publish_workbook(products, audit, args)

    def test_catalog_reference_updates_trigger_republish(self):
        new = copy.deepcopy(self.catalog)
        new['education']['reviewed_on'] = '2026-10-20'
        self.assertTrue(needs_publication(self.catalog, new))

    def test_invalid_feed_url_is_not_published_or_leaked(self):
        self.args.cdms = 'https://user:secret@example.com/private'
        before = self.out.read_bytes()
        with patch('scheduled_update.refresh') as refresh:
            self.assertEqual(run(self.args), 1)
            refresh.assert_not_called()
        self.assertEqual(before, self.out.read_bytes())
        self.assertFalse(self.out.with_name('sync-status.json').exists())

    def test_scheduled_partial_provider_feed_blocks_release(self):
        args = SimpleNamespace(
            output=str(self.out),
            cdms='https://example.com/feed',
            require_complete_feeds=True,
        )
        before = self.out.read_bytes()
        with patch('refresh_epa.read_feed', return_value={'source': 'CDMS', 'products': []}):
            with self.assertRaisesRegex(ValueError, 'complete'):
                publish_workbook(
                    copy.deepcopy(self.catalog['products']), self.catalog['meta']['audit'], args
                )
        self.assertEqual(self.out.read_bytes(), before)

    def test_older_provider_revision_is_rejected(self):
        p = copy.deepcopy(next(p for p in self.catalog['products'] if p.get('cdms')))
        p['cdms']['source_updated'] = '2026-10-01'
        feed = {
            'schema_version': 1,
            'source': 'CDMS',
            'retrieved_on': today(),
            'products': [
                {
                    'registration_number': p['id'],
                    'name': p['name'],
                    'source_url': p['cdms']['source_url'],
                    'source_updated': '2026-09-01',
                }
            ],
        }
        with self.assertRaisesRegex(ValueError, 'older'):
            enrich([p], feed, today(), 'CDMS')

    def test_worker_end_to_end_with_fixture_download(self):
        # Moved from the removed record_store tests: a real workbook parse through
        # run(), repeated, then a network failure that must leave output untouched.
        rows = [record(REG_NUM='100-' + str(i)) for i in range(1, 6)]
        fixture(self.root / 'first.xlsx', rows)
        products, audit = read_workbook(self.root / 'first.xlsx', '2026-10-19')
        first = {
            'mode': 'live',
            'products': products,
            'meta': {'audit': audit, 'source_snapshot_date': '2026-09-21', 'imported_at': 'x'},
        }
        self.out.write_text(json.dumps(first))
        rows[0]['STATUS'] = 'Conditional'

        def fake_download(destination):
            fixture(destination, rows)
            return {'bytes': destination.stat().st_size, 'last_modified': None}

        with patch('refresh_epa.download_workbook', side_effect=fake_download):
            self.assertEqual(run(self.args), 0)
            published = self.out.read_bytes()
            self.assertEqual(self.status()['changes']['changed'], 1)
            self.assertEqual(run(self.args), 0)
            self.assertEqual(published, self.out.read_bytes())
        with patch(
            'refresh_epa.download_workbook', side_effect=ValueError('fixture network failure')
        ):
            self.assertEqual(run(self.args), 1)
        self.assertEqual(published, self.out.read_bytes())

    def test_a_failure_while_writing_publishes_nothing(self):
        """All four files are staged before any is replaced."""
        import catalog

        self.candidate = copy.deepcopy(self.catalog)
        self.candidate['products'][0]['name_raw'] = 'Revised by EPA'
        before = self.out.read_bytes()
        real = catalog._stage
        calls = []

        def failing(path, text):
            calls.append(path)
            if len(calls) == 4:  # sync-status.json, the last one staged
                raise OSError('disk full')
            return real(path, text)

        with (
            patch('scheduled_update.refresh', side_effect=self.fake_refresh),
            patch('catalog._stage', side_effect=failing),
        ):
            self.assertEqual(run(self.args), 1)
        self.assertEqual(before, self.out.read_bytes())
        for name in ('update-history.json', 'epa-import-audit.json', 'sync-status.json'):
            self.assertFalse(self.out.with_name(name).exists(), name)
        self.assertEqual(sorted(p.name for p in self.out.parent.iterdir()), ['catalog.json'])

    def test_failure_says_why_without_urls_or_tokens(self):
        error = ValueError(
            'CDMS feed https://feeds.example/x?token=abc returned 500; api_key=s3cr3t '
            'Bearer abcdef ' + 'A' * 40
        )
        stderr = io.StringIO()
        with (
            patch('scheduled_update.refresh', side_effect=error),
            patch.dict('os.environ', {'CDMS_FEED_TOKEN': 'abcdef'}),
            redirect_stderr(stderr),
        ):
            self.assertEqual(run(self.args), 1)
        text = stderr.getvalue()
        self.assertIn('Scheduled update failed (ValueError): CDMS feed [url] returned 500', text)
        self.assertIn('Nothing was written', text)
        for secret in ('https://', 'feeds.example', 'abc', 's3cr3t', 'abcdef', 'A' * 40):
            self.assertNotIn(secret, text)

    def test_download_must_match_the_header_check(self):
        """A download that isn't the file EPA's HEAD described (stale cache, mid-upload)
        fails: recording the new headers against it would skip the real update next week."""
        rows = [record(REG_NUM='100-' + str(i)) for i in range(1, 6)]
        fixture(self.root / 'first.xlsx', rows)
        products, audit = read_workbook(self.root / 'first.xlsx', '2026-10-19')
        self.out.write_text(
            json.dumps(
                {
                    'mode': 'live',
                    'products': products,
                    'meta': {
                        'audit': audit,
                        'source_snapshot_date': '2026-09-21',
                        'imported_at': 'x',
                    },
                }
            )
        )
        before = self.out.read_bytes()
        rows[0]['STATUS'] = 'Conditional'
        received = {}

        def fake_download(destination):
            fixture(destination, rows)
            return dict(received, bytes=destination.stat().st_size)

        size = None
        with patch('refresh_epa.download_workbook', side_effect=fake_download):
            fixture(self.root / 'probe.xlsx', rows)
            size = (self.root / 'probe.xlsx').stat().st_size
            for headers, got in (
                ({'etag': '"v2"', 'content_length': str(size + 1)}, {}),
                (
                    {'etag': '"v2"', 'content_length': str(size), 'last_modified': 'Tue'},
                    {'last_modified': 'Mon'},
                ),
            ):
                with self.subTest(headers=headers):
                    self.probe_mock.return_value = headers
                    received.clear()
                    received.update(got)
                    self.assertEqual(run(self.args), 1)
                    self.assertEqual(before, self.out.read_bytes())
                    self.assertFalse(self.out.with_name('sync-status.json').exists())
            self.probe_mock.return_value = {
                'etag': '"v2"',
                'content_length': str(size),
                'last_modified': 'Tue',
            }
            received.clear()
            received.update({'last_modified': 'Tue'})
            self.assertEqual(run(self.args), 0)
        self.assertEqual(self.status()['source_headers']['content_length'], str(size))

    def test_a_run_has_one_timestamp(self):
        """The check time, publication time, catalog meta and every product's imported_at
        are the same instant (they were up to 880 distinct ones)."""
        rows = [record(REG_NUM='100-' + str(i)) for i in range(1, 6)]
        fixture(self.root / 'first.xlsx', rows)
        products, audit = read_workbook(self.root / 'first.xlsx', '2026-10-19')
        self.out.write_text(
            json.dumps({'mode': 'live', 'products': products, 'meta': {'audit': audit}})
        )
        rows[0]['STATUS'] = 'Conditional'

        def fake_download(destination):
            fixture(destination, rows)
            return {'bytes': destination.stat().st_size}

        with patch('refresh_epa.download_workbook', side_effect=fake_download):
            self.assertEqual(run(self.args), 0)
        published = json.loads(self.out.read_text())
        status = self.status()
        history = json.loads(self.out.with_name('update-history.json').read_text())
        meta = published['meta']
        stamps = {p['imported_at'] for p in published['products']} | {
            meta['last_successful_sync'],
            meta['source_checked'],
            meta['imported_at'],
            meta['source_updates']['EPA']['checked_at'],
            status['checked_at'],
            status['last_publication_at'],
            history['updates'][0]['checked_at'],
            history['updates'][0]['published_at'],
        }
        self.assertEqual(len(stamps), 1, stamps)


class HistoryRecordsTest(unittest.TestCase):
    def test_keeps_small_change_lists_whole(self):
        from scheduled_update import history_records

        changes = [
            {'registration_number': str(i), 'action': 'changed', 'fields': []} for i in range(3)
        ]
        self.assertEqual(history_records(changes), {'records': changes})

    def test_caps_long_change_lists_and_counts_the_rest(self):
        from scheduled_update import MAX_HISTORY_RECORDS, history_records

        changes = [
            {'registration_number': str(i), 'action': 'changed', 'fields': []} for i in range(880)
        ]
        kept = history_records(changes)
        self.assertEqual(kept['records'], changes[:MAX_HISTORY_RECORDS])
        self.assertEqual(kept['records_omitted'], 880 - MAX_HISTORY_RECORDS)


class ScheduleTest(unittest.TestCase):
    """The schedule is written three times: the cron in data-update.yml (what runs),
    SCHEDULE (published in sync-status.json) and AUTOMATION (the catalog's text)."""

    DAYS = ('Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays')

    def test_schedule_and_automation_text_match_the_workflow(self):
        from scheduled_update import AUTOMATION, SCHEDULE, WORKFLOW

        workflow = (ROOT.parent / '.github/workflows/data-update.yml').read_text(encoding='utf-8')
        crons = re.findall(r"^\s*- cron: '([^']+)'", workflow, re.M)
        zones = re.findall(r'^\s*timezone: (\S+)', workflow, re.M)
        self.assertEqual(len(crons), 1, 'one scheduled run')
        self.assertEqual(SCHEDULE['cron'], crons[0])
        self.assertEqual(SCHEDULE['timezone'], zones[0])
        self.assertTrue(WORKFLOW.endswith('/data-update.yml'))
        minute, hour, dom, month, dow = crons[0].split()
        self.assertEqual((dom, month), ('*', '*'), 'a weekly schedule')
        when = f'weekly on {self.DAYS[int(dow)]} at {int(hour):02}:{int(minute):02} {zones[0]}'
        self.assertIn(when, AUTOMATION)


if __name__ == '__main__':
    unittest.main()
