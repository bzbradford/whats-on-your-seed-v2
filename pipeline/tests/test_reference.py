"""reference.py: every reference file loads through its validator, and malformed files fail."""

import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import reference
from reference import (
    REFERENCE,
    base_regno,
    load_education,
    load_json,
    load_label_files,
    load_name_casing,
    load_registrant_aliases,
    load_scope,
)

LOADERS = {
    'education.json': reference.load_education,
    'ingredient-types.json': reference.load_ingredient_type_overrides,
    'ingredients.json': reference.load_ingredient_reference,
    'label-files.json': reference.load_label_files,
    'label-specs.json': reference.load_label_specs,
    'name-casing.json': reference.load_name_casing,
    'name-corrections.json': reference.load_name_corrections,
    'registrant-aliases.json': reference.load_registrant_aliases,
    'scope.json': reference.load_scope,
    'source-references.json': reference.load_source_references,
}


class ReferenceFileTests(unittest.TestCase):
    def test_every_file_has_a_loader_about_text_and_a_schema_version(self):
        self.assertEqual(sorted(p.name for p in REFERENCE.glob('*.json')), sorted(LOADERS))
        for name, load in LOADERS.items():
            with self.subTest(name=name):
                raw = json.loads((REFERENCE / name).read_text(encoding='utf-8'))
                self.assertTrue(raw.get('_about', '').strip())
                self.assertEqual(raw.get('schema_version'), 1)
                self.assertTrue(load())

    def test_about_is_never_published_and_the_version_only_where_it_was(self):
        self.assertNotIn('_about', reference.SCOPE)
        self.assertNotIn('schema_version', reference.SCOPE)
        self.assertNotIn('_about', reference.EDUCATION)
        self.assertNotIn('_about', reference.INGREDIENTS)
        self.assertNotIn('schema_version', reference.INGREDIENTS)
        specs = reference.load_label_specs()
        self.assertNotIn('_about', specs)
        self.assertEqual(specs['schema_version'], 1)

    def write(self, data):
        d = tempfile.mkdtemp()
        path = pathlib.Path(d) / 'file.json'
        path.write_text(json.dumps(data), encoding='utf-8')
        return path

    def test_unknown_schema_version_fails(self):
        with self.assertRaisesRegex(ValueError, 'schema_version'):
            load_json('x.json', self.write({'schema_version': 2}))
        with self.assertRaises(ValueError):
            load_json('x.json', self.write([]))

    def test_malformed_scope_fails(self):
        good = json.loads((REFERENCE / 'scope.json').read_text(encoding='utf-8'))
        for change in (
            {'sites': []},
            {'sites': ['A', 'A']},
            {'timezone': 'Mars/Olympus'},
            {'excluded_registrations': '101563-4'},
            {'excluded_registrations': [{'registration_number': '101563-4', 'name': 'X'}]},
            {
                'excluded_registrations': [
                    {'registration_number': '1-2-3', 'name': 'X', 'reason': 'DP'}
                ]
            },
            {
                'excluded_registrations': [
                    {'registration_number': '1-2', 'name': 'X', 'reason': 'r'}
                ],
                'kept_storage_products': [
                    {'registration_number': '1-2', 'name': 'X', 'reason': 'r'}
                ],
            },
            {'status_date_start': 'yesterday'},
        ):
            with self.subTest(change=change), self.assertRaises(ValueError):
                load_scope(self.write({**good, **change}))

    def test_malformed_education_fails(self):
        good = json.loads((REFERENCE / 'education.json').read_text(encoding='utf-8'))
        bmp = dict(good['bmps'][0], source_ids=['no-such-source'])
        for change in ({'bmps': [bmp]}, {'signals': []}, {'reviewed_on': 'Oct 2026'}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                load_education(self.write({**good, **change}))

    def test_malformed_label_files_fail(self):
        for data in (
            {'supplemental_only': []},
            {'supplemental_only': {'label.pdf': {'reviewed_on': '2026-11-25'}}},
            {'supplemental_only': {'000264-00968-20260625.pdf': {'reviewed_on': 'soon'}}},
        ):
            with self.subTest(data=data), self.assertRaises(ValueError):
                load_label_files(self.write(data))

    def test_malformed_name_casing_fails(self):
        good = json.loads((REFERENCE / 'name-casing.json').read_text(encoding='utf-8'))
        for change in ({'acronyms': 'BASF'}, {'words': ['']}, {'legal_suffixes': ['LLC']}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                load_name_casing(self.write({**good, **change}))

    def test_malformed_kept_separate_fails(self):
        good = json.loads((REFERENCE / 'registrant-aliases.json').read_text(encoding='utf-8'))
        for kept in (
            [{'companies': ['100'], 'reason': 'One company only.'}],
            [{'companies': ['100', 'Syngenta'], 'reason': 'Not a number.'}],
            [{'companies': ['100', '67979']}],
        ):
            with self.subTest(kept=kept), self.assertRaises(ValueError):
                load_registrant_aliases(self.write({**good, 'kept_separate': kept}))

    def test_base_registration(self):
        self.assertEqual(base_regno('5905-491-38167'), '5905-491')
        self.assertEqual(base_regno('100-1648'), '100-1648')


if __name__ == '__main__':
    unittest.main()
