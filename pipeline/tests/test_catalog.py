import copy
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import json
import tempfile
from types import SimpleNamespace
from unittest.mock import patch

from catalog import catalog_meta, publish
from reference import SCOPE, load_ingredient_reference, regno, source_url

DAY = '2026-10-16'


def products():
    """A minimal published product, as the workbook importer produces it."""
    return [
        {
            'id': '100-123',
            'registration_number': '100-123',
            'name': 'Validation fixture — not a commercial product',
            'registrant': 'Test',
            'sites': [SCOPE['sites'][11]],
            'ingredients': [{'name': 'Metalaxyl', 'percent': 25, 'cas': None, 'pc_code': None}],
            'epa_verified': True,
            'greenbook': None,
        }
    ]


class CatalogTests(unittest.TestCase):
    def test_ingredient_purposes_are_a_list_with_a_joined_string(self):
        entries = {
            'fluopyram': {'name': 'Fluopyram', 'purposes': ['Fungicide', 'Nematicide']},
        }
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d) / 'ingredients.json'
            path.write_text(json.dumps(entries))
            ref = load_ingredient_reference(path)
            self.assertEqual(ref['fluopyram']['purpose'], 'Fungicide / Nematicide')
            self.assertEqual(ref['fluopyram']['purposes'], ['Fungicide', 'Nematicide'])
            for bad in ({'name': 'X', 'purposes': []}, {'name': 'X', 'purpose': 'Fungicide'}):
                path.write_text(json.dumps({'x': bad}))
                with self.assertRaises(ValueError):
                    load_ingredient_reference(path)
        for entry in load_ingredient_reference().values():
            self.assertTrue(entry['purposes'])
            self.assertEqual(entry['purpose'].lower(), ' / '.join(entry['purposes']).lower())

    def test_exact_14_sites_and_blank_start(self):
        self.assertEqual(len(SCOPE['sites']), 14)
        self.assertIsNone(SCOPE['status_date_start'])

    def test_distributor_number_preserved(self):
        self.assertEqual(regno('071532-00022-007969'), '71532-22-7969')

    def test_no_javascript_source_link(self):
        with self.assertRaises(ValueError):
            source_url('javascript:alert(1)')

    def test_loss_guard_against_previous_catalog(self):
        many = []
        for i in range(5):
            x = copy.deepcopy(products()[0])
            x['id'] = x['registration_number'] = '100-' + str(100 + i)
            many.append(x)
        previous = publish(None, many, {})
        with self.assertRaisesRegex(ValueError, '30%'):
            publish(previous, many[:2], {})
        self.assertEqual(len(publish(previous, many[:2], {}, True)['products']), 2)
        self.assertEqual(len(publish(previous, many[:4], {})['products']), 4)

    def guarded(self, change, count=10, previous=None, **kwargs):
        """publish() over `count` products after `change(product, index)` on each."""
        site = SCOPE['sites'][0]
        before = []
        for i in range(count):
            p = copy.deepcopy(products()[0])
            p['id'] = '100-' + str(100 + i)
            p['sites'] = [site]
            p['safety'] = {'signal_word': 'CAUTION', 'restricted_use_raw': 'N', 'label_url': 'x'}
            before.append(p)
        after = copy.deepcopy(before)
        for i, p in enumerate(after):
            change(p, i)
        old = {**publish(None, before, {}), **(previous or {})}
        return publish(old, after, {}, **kwargs)

    def test_a_wiped_field_or_site_fails(self):
        def wipe(field):
            return lambda p, i: p['safety'].update({field: None})

        def rename_site(p, i):
            p['sites'] = [SCOPE['sites'][1]]

        for what, change in (
            ('signal words', wipe('signal_word')),
            ('restricted-use flags', wipe('restricted_use_raw')),
            ('label links', wipe('label_url')),
            ('products with ingredients', lambda p, i: p.update(ingredients=[])),
            ('Alfalfa', rename_site),
        ):
            with self.subTest(what=what):
                with self.assertRaisesRegex(ValueError, what + '.* 10 -> 0'):
                    self.guarded(change)
                self.assertTrue(self.guarded(change, allow_large_change=True))

    def test_partial_drops(self):
        def drop(n):
            return lambda p, i: p['safety'].update(label_url=None) if i < n else None

        with self.assertRaisesRegex(ValueError, 'label links 10 -> 5'):
            self.guarded(drop(5))
        # Under 5 products is ordinary for a small site or field; under 30% for a large one.
        self.assertTrue(self.guarded(drop(4)))
        self.assertTrue(self.guarded(drop(6), count=20))
        with self.assertRaisesRegex(ValueError, 'label links 3 -> 0'):
            self.guarded(drop(3), count=3)

    def test_a_site_changed_in_the_scope_file_needs_no_override(self):
        """The site is no longer (or not yet) in both scopes, so it isn't compared."""

        def move(p, i):
            p['sites'] = [SCOPE['sites'][1]]

        old_scope = {**SCOPE, 'sites': ['Old name', *SCOPE['sites'][1:]]}
        self.assertTrue(self.guarded(move, previous={'scope': old_scope}))

    def test_catalog_meta_is_built_once_from_the_run(self):
        audit = {'workbook_created_at': '2026-09-21T11:58:19Z', 'sha256': 'a' * 64}
        args = dict(date_end=DAY, audit=audit, automation='Weekly', greenbook={}, cdms={})
        meta = catalog_meta(run_at='T', downloaded=True, **args)
        self.assertEqual(
            (meta['last_successful_sync'], meta['source_checked'], meta['imported_at']),
            ('T', 'T', 'T'),
        )
        self.assertEqual(meta['automation'], 'Weekly')
        self.assertEqual(meta['source_snapshot_date'], '2026-09-21')
        self.assertEqual(meta['source_acquisition'], 'Official EPA download')
        self.assertIn('stored-grain products', meta['coverage_note'])
        self.assertNotIn('quarantined_count', meta)
        self.assertNotIn('distributor', meta['coverage_note'])
        args['audit'] = {**audit, 'unlisted_distributor_products': 1251}
        note = catalog_meta(run_at='T', downloaded=True, **args)['coverage_note']
        self.assertIn('Also not listed: 1,251 active distributor products', note)
        local = catalog_meta(run_at='T', downloaded=False, **args)
        self.assertIsNone(local['source_checked'])
        self.assertEqual(local['source_acquisition'], 'User-supplied EPA workbook')


if __name__ == '__main__':
    unittest.main()


class SourceReferenceTests(unittest.TestCase):
    """reference/source-references.json is the only source of the saved Greenbook/CDMS
    links: edits and removals there must reach the next publication."""

    GB = {
        'name': 'Example',
        'source_url': 'https://www.greenbook.net/products/1/example',
        'source_updated': '2026-01-02',
        'retrieved_at': '2026-10-16',
        'warnings': [],
    }

    def links(self, refs, products):
        from refresh_epa import reference_links

        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d) / 'refs.json'
            path.write_text(json.dumps(refs))
            return reference_links(products, path)

    def test_the_file_wins_and_stale_entries_are_reported(self):
        corrected = dict(self.GB, name='Corrected name')
        products = [{'id': '100-1'}, {'id': '100-2'}]
        counts = self.links(
            {'100-1': {'greenbook': corrected}, '9-9': {'greenbook': self.GB}}, products
        )
        self.assertEqual(products[0]['greenbook']['name'], 'Corrected name')
        self.assertEqual(
            products[0]['greenbook']['state'], 'Saved reference; not automatically refreshed'
        )
        # Removed from the file (100-2 had none): nothing is carried over.
        self.assertNotIn('greenbook', products[1])
        self.assertEqual(counts, {'Greenbook': 1, 'CDMS': 0, 'stale': ['9-9']})

    def test_publish_ignores_the_previous_catalogs_links(self):
        """A correction in the file beats the block already published."""
        from refresh_epa import publish_workbook

        with tempfile.TemporaryDirectory() as d:
            refs = pathlib.Path(d) / 'refs.json'
            refs.write_text(json.dumps({}))
            out = pathlib.Path(d) / 'catalog.json'
            previous = {
                'meta': {},
                'products': [{'id': '100-123', 'greenbook': dict(self.GB, name='Old name')}],
            }
            out.write_text(json.dumps(previous))
            products_ = products()
            audit = {'status_date_end': '2026-10-16', 'workbook_created_at': '2026-10-16T00:00:00Z'}
            args = SimpleNamespace(output=str(out))
            with patch('reference.SOURCE_REFERENCES', refs):
                public = publish_workbook(products_, audit, args)
            self.assertIsNone(public['products'][0].get('greenbook'))

    def test_malformed_entries_fail(self):
        from reference import load_source_references

        bad = [
            [],
            {'100-1': {'greenbook': dict(self.GB, source_url='https://example.com/x')}},
            {'100-1': {'greenbook': dict(self.GB, retrieved_at='16 Oct')}},
            {'100-1': {'other': {}}},
            {'not a number': {'greenbook': self.GB}},
            {
                '100-1': {
                    'cdms': {
                        **self.GB,
                        'source_url': 'https://www.cdms.net/x',
                        'documents': [{'url': 'http://evil'}],
                    }
                }
            },
        ]
        for refs in bad:
            with self.subTest(refs=refs), tempfile.TemporaryDirectory() as d:
                path = pathlib.Path(d) / 'refs.json'
                path.write_text(json.dumps(refs))
                with self.assertRaises(ValueError):
                    load_source_references(path)

    def test_the_committed_file_is_well_formed(self):
        from reference import load_source_references

        self.assertTrue(load_source_references())
