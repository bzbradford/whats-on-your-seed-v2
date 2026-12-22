"""Check the actual committed catalog independently of source availability."""

import collections
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from ingredient_types import ingredient_types
from reference import (
    INGREDIENT_TYPES,
    SCOPE,
    base_regno,
    load_education,
    load_ingredient_reference,
    norm,
    regno,
    valid_date,
)

ROOT = pathlib.Path(__file__).resolve().parents[1]


class PublishedCatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = json.loads(
            (ROOT.parent / 'public/data/catalog.json').read_text(encoding='utf-8')
        )
        cls.products = cls.catalog['products']
        cls.audit = json.loads(
            (ROOT.parent / 'public/data/epa-import-audit.json').read_text(encoding='utf-8')
        )

    def test_census_and_site_counts_reconcile(self):
        ids = [p['id'] for p in self.products]
        self.assertTrue(ids)
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(self.audit['published_products'], len(ids))
        self.assertEqual(
            self.audit['active_matching_site_rows'], len(ids) + len(self.audit['excluded_records'])
        )
        counts = collections.Counter(s for p in self.products for s in p['sites'])
        self.assertEqual(self.audit['counts_by_site'], {s: counts[s] for s in SCOPE['sites']})

    def test_scope_status_dates_and_identity(self):
        end = valid_date(self.catalog['meta']['status_date_end'])
        for p in self.products:
            self.assertEqual(p['id'], regno(p['registration_number']))
            self.assertEqual(p['status'], 'Active Products')
            self.assertTrue(p['sites'])
            self.assertTrue(set(p['sites']) <= set(SCOPE['sites']))
            self.assertLessEqual(valid_date(p['status_date']), end)
            self.assertIsInstance(p['source_row'], int)

    def test_exclusions_and_missing_data_disclosed(self):
        excluded = {p['registration_number'] for p in self.audit['excluded_records']}
        self.stored_grain = {e['registration_number'] for e in SCOPE['excluded_registrations']}
        for p in self.products:
            self.assertNotIn(p['id'], excluded)
            # Stored-grain products (scope.json), also as distributor records.
            self.assertNotIn(p['id'], self.stored_grain)
            self.assertNotIn(base_regno(p['id']), self.stored_grain)
            if not p['ingredients']:
                self.assertEqual(p['ingredient_quality'], 'missing')
                self.assertIn('Active ingredients are missing', p['notes'])
            if p['ingredient_quality'] == 'base-linked':
                self.assertEqual(p['base_registration'], base_regno(p['id']))
                self.assertIsInstance(p['base_source_row'], int)

    def test_display_names_are_the_cleaned_epa_names(self):
        from names import display_names

        shown, _ = display_names(self.products)
        for p, (name, registrant) in zip(self.products, shown, strict=True):
            self.assertIsInstance(p['name_raw'], str)
            self.assertIsInstance(p['registrant_raw'], str)
            self.assertEqual(p['name'], name, p['id'])
            self.assertEqual(p['registrant'], registrant, p['id'])
            self.assertEqual(p['name'], p['name'].strip())
        # The reviewed punctuation-only duplicates are gone from the filter.
        shown = {p['registrant'] for p in self.products}
        self.assertNotIn('Albaugh, Llc.', shown)
        self.assertEqual(sum(r.startswith('BASF Agricultural') for r in shown), 1)

    def test_provenance_agrees_between_files(self):
        self.assertEqual(self.catalog['meta']['audit'], self.audit)
        self.assertEqual(
            self.catalog['meta']['source_snapshot_date'], self.audit['workbook_created_at'][:10]
        )
        self.assertEqual(len(self.audit['sha256']), 64)
        self.assertEqual(self.catalog['scope']['sites'], SCOPE['sites'])

    def test_status_audit_and_history_describe_the_same_publication(self):
        status = json.loads((ROOT.parent / 'public/data/sync-status.json').read_text())
        history = json.loads((ROOT.parent / 'public/data/update-history.json').read_text())
        latest = history['updates'][0]
        self.assertEqual(status['workbook_sha256'], self.audit['sha256'])
        self.assertEqual(latest['workbook_sha256'], status['workbook_sha256'])
        self.assertEqual(latest['published_at'], status['last_publication_at'])
        self.assertEqual(status['last_publication_at'], self.catalog['meta']['imported_at'])
        for key in ('outcome', 'publication_reasons', 'message'):
            self.assertEqual(latest[key], status[key], key)
        self.assertEqual(latest['counts'], status['changes'])

    def test_label_links_follow_the_label_file_review(self):
        from reference import LABEL_FILES

        supplemental = LABEL_FILES['supplemental_only']
        for p in self.products:
            s = p['safety']
            if s['label_url']:
                self.assertNotIn(s['label_url'].rsplit('/', 1)[1], supplemental, p['id'])
            for x in s.get('supplemental_labels', []):
                name = x['url'].rsplit('/', 1)[1]
                self.assertIn(name, supplemental, p['id'])
                self.assertEqual(
                    x['description'],
                    supplemental[name].get('description', 'Supplemental labeling'),
                )

    def test_saved_links_are_the_source_reference_file(self):
        from reference import load_source_references

        refs = load_source_references()
        for p in self.products:
            for key in ('greenbook', 'cdms'):
                saved = refs.get(p['id'], {}).get(key)
                if saved:
                    expected = dict(saved, state='Saved reference; not automatically refreshed')
                    self.assertEqual(p[key], expected, p['id'])
                else:
                    self.assertFalse(p.get(key), p['id'])

    def test_product_hazard_counts_and_no_distributor_label_guess(self):
        counts = collections.Counter(
            p['safety']['signal_word'] or 'NOT_SUPPLIED' for p in self.products
        )
        self.assertEqual(dict(counts), self.audit['signal_word_counts'])
        self.assertEqual(
            sum(p['safety']['restricted_use'] is True for p in self.products),
            self.audit['restricted_use_products'],
        )
        for p in self.products:
            s = p['safety']
            self.assertIn(
                s['signal_word_state'], ('reported', 'reported-none', 'missing', 'unrecognized')
            )
            if s['signal_word'] == 'NONE':
                self.assertEqual(s['signal_word_state'], 'reported-none')
            if p['record_type'] == 'DP':
                self.assertIsNone(s['label_url'])
                # EPA's "N" on a distributor record says nothing about it.
                self.assertIsNot(s['restricted_use'], False, p['id'])
            if s['label_url']:
                filename = s['label_url'].rsplit('/', 1)[1]
                filed_as = '-'.join(str(int(x)) for x in filename.split('-')[:2])
                self.assertEqual(filed_as, s.get('label_registration', p['id']))
                if filed_as != p['id']:
                    self.assertIn('former number ' + filed_as, p['notes'])
                self.assertLessEqual(
                    valid_date(s['label_date']), self.catalog['meta']['status_date_end']
                )

    def test_matrix_source_fields_and_label_specs(self):
        from reference import load_label_specs

        self.assertEqual(self.catalog['label_specs'], load_label_specs())
        self.assertEqual(
            sum(bool(p['first_registration_date']) for p in self.products),
            self.audit['first_registration_dates'],
        )
        self.assertEqual(
            sum(bool(p['target_pests_raw']) for p in self.products),
            self.audit['product_pest_indexes'],
        )
        for r in self.catalog['label_specs']['records']:
            # Weekly EPA data may retire a product or supersede a reviewed label.
            # The UI must mark the extract stale; that is not an invalid import.
            self.assertEqual(r['registration_number'], regno(r['registration_number']))
            self.assertTrue(r['composition'])
            self.assertTrue(r['source_url'].startswith('https://www3.epa.gov/'))

    def test_ingredient_types_cover_every_ingredient(self):
        names = [a['name'] for p in self.products for a in p['ingredients']]
        published = self.catalog['ingredient_types']
        self.assertEqual(set(published), {norm(n) for n in names})
        self.assertEqual(published, ingredient_types(self.products))
        self.assertTrue(all(v['type'] in INGREDIENT_TYPES for v in published.values()))

    def test_distributor_records_take_their_published_base_type(self):
        by_id = {p['id']: p for p in self.products}
        inherited = 0
        for p in self.products:
            base = by_id.get(base_regno(p['id']))
            if 'pesticide_type_raw' in p:
                inherited += 1
                self.assertEqual(p['record_type'], 'DP')
                self.assertNotEqual(p['pesticide_type_raw'], p['pesticide_type'])
                self.assertIn('EPA lists this distributor record as', p['notes'])
            if p['record_type'] == 'DP' and base and base['record_type'] == 'Sec3':
                self.assertEqual(p['pesticide_type'], base['pesticide_type'], p['id'])
        self.assertEqual(self.audit['inherited_pesticide_types'], inherited)

    def test_classification_sources_and_published_guide(self):
        refs = load_ingredient_reference()
        self.assertEqual(self.catalog['ingredient_reference'], refs)
        self.assertEqual(self.catalog['education'], load_education())
        for key, r in refs.items():
            self.assertEqual(key, ' '.join(key.lower().split()))
            scheme = 'FRAC' if r.get('frac_code') else 'IRAC'
            self.assertEqual(r['group'], scheme + ' ' + r[scheme.lower() + '_code'])
            self.assertIn(
                'www.frac.info' if scheme == 'FRAC' else 'irac-online.org', r['source_url']
            )
            valid_date(r['reviewed_on'])
        # Distinct schemes and historically changed classifications must stay explicit.
        self.assertEqual(refs['metalaxyl-m']['frac_code'], '4')
        self.assertIn('Mefenoxam', refs['metalaxyl-m']['synonyms'])
        self.assertEqual(refs['extract of reynoutria sachalinensis']['frac_code'], 'P05')
        self.assertEqual(refs['picarbutrazox']['frac_code'], 'U17')
        self.assertEqual(refs['thiamethoxam']['irac_code'], '4A')


if __name__ == '__main__':
    unittest.main()
