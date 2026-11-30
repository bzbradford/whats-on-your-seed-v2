import contextlib
import io
import json
import pathlib
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import name_audit
from name_audit import audit, company_number, edit_distance, report

ROOT = pathlib.Path(__file__).resolve().parents[1]


def product(rid, registrant, raw=None, name='Product', ingredients=()):
    p = {
        'id': rid,
        'name': name,
        'registrant': registrant,
        'ingredients': [{'name': n, 'pc_code': c} for n, c in ingredients],
    }
    if raw is not None:
        p['registrant_raw'] = raw
    return p


def catalog(*products, reference=None):
    return {'products': list(products), 'ingredient_reference': reference or {}}


ALIASES = {
    'registrants': [
        {'match': ['Albaugh, Llc', 'Albaugh, Llc.'], 'display': 'Albaugh, LLC', 'reason': 'r'},
        {
            'match': ['Novozymes Bioag, Inc.', 'Novozymes Biologicals, Inc.'],
            'display': 'Novozymes',
            'reason': 'r',
        },
        {'match': ['Gone Co', 'Gone Company'], 'display': 'Gone Co.', 'reason': 'r'},
    ]
}


class EditDistanceTests(unittest.TestCase):
    def test_levenshtein(self):
        self.assertEqual(edit_distance('kitten', 'sitting'), 3)
        self.assertEqual(edit_distance('', 'abc'), 3)
        self.assertEqual(edit_distance('same', 'same'), 0)

    def test_limit_stops_early(self):
        self.assertEqual(edit_distance('abcdef', 'uvwxyz', limit=2), 3)
        self.assertEqual(edit_distance('a', 'abcdefgh', limit=2), 3)
        self.assertEqual(edit_distance('kitten', 'sitting', limit=3), 3)

    def test_company_number(self):
        self.assertEqual(company_number('100-1508'), '100')
        self.assertEqual(company_number('264-968-7969'), '7969')


class AuditTests(unittest.TestCase):
    def test_alias_issues(self):
        result = audit(
            catalog(
                # Spellings match loosely: "Albaugh, Llc." is covered by "Albaugh, Llc".
                product('1-1', 'Albaugh, LLC', 'Albaugh, Llc'),
                product('2-1', 'Novozymes', 'Novozymes Bioag, Inc.'),
            ),
            ALIASES,
        )
        self.assertEqual(
            result['alias_issues'],
            [
                'partly hit: "Novozymes" (absent: "Novozymes Biologicals, Inc.")',
                'never hit: "Gone Co." (no spelling is in the data)',
            ],
        )

    def test_loose_key_groups_not_yet_pinned(self):
        result = audit(
            catalog(
                product('1-1', 'X Seed, LLC', 'X Seed, Llc'),
                product('1-2', 'X Seed, LLC', 'X Seed Llc'),
                product('2-1', 'Albaugh, LLC', 'Albaugh, Llc'),
                product('3-1', 'Albaugh, LLC', 'Albaugh, Llc.'),
            ),
            ALIASES,
        )
        [group] = result['unpinned_registrant_groups']
        self.assertEqual(group['name'], 'X Seed, LLC')
        self.assertEqual(group['raw'], ['X Seed Llc (1)', 'X Seed, Llc (1)'])
        self.assertEqual(result['registrants'], {'raw': 4, 'shown': 2})

    def test_registrant_candidates_are_reported_with_company_numbers(self):
        result = audit(
            catalog(
                product('73049-1', 'Sumitomo Biorational Company LLC'),
                product('1021-1', 'Sumitomo Biorational Company, LLC, d/b/a MGK'),
                product('73314-1', 'Novozymes BioAg, Inc.'),
                product('70127-1', 'Novozymes Biologicals, Inc.'),
                product('72330-1', 'Anderson Seeds'),
                product('72881-1', 'The Andersons, Inc.'),
                # Generic words alone never make a candidate.
                product('5-1', 'Clark Seeds, Inc.'),
                product('6-1', 'Parke Seeds, Inc.'),
                product('7-1', 'Corn Belt Hybrids'),
                product('8-1', 'Corn Genetics, Inc.'),
            ),
            {'registrants': []},
        )
        pairs = {tuple(d['name'] for d in c['names']): c for c in result['registrant_candidates']}
        self.assertEqual(
            set(pairs),
            {
                (
                    'Sumitomo Biorational Company LLC',
                    'Sumitomo Biorational Company, LLC, d/b/a MGK',
                ),
                ('Novozymes BioAg, Inc.', 'Novozymes Biologicals, Inc.'),
                ('Anderson Seeds', 'The Andersons, Inc.'),
            },
        )
        sumitomo = pairs[
            ('Sumitomo Biorational Company LLC', 'Sumitomo Biorational Company, LLC, d/b/a MGK')
        ]
        self.assertIn('same name apart from legal form or d/b/a', sumitomo['reasons'])
        self.assertEqual(sumitomo['names'][1]['company_numbers'], ['1021'])

    def test_product_and_ingredient_sections(self):
        result = audit(
            catalog(
                product('1-1', 'A', name='Acephate 75 SP', ingredients=[('Thiram', '079801')]),
                product('1-2', 'A', name='Acephate 75SP', ingredients=[('Thirram', '079801')]),
                product('1-3', 'A', name='Herculex® I', ingredients=[('thiram', '079801')]),
                product('1-4', 'A', name='Herculex I'),
            ),
            {'registrants': []},
        )
        self.assertEqual(result['product_spacing_variants'], [['Acephate 75 SP', 'Acephate 75SP']])
        self.assertEqual(result['product_loose_duplicates'], [['Herculex I', 'Herculex® I']])
        self.assertEqual(result['ingredient_loose_duplicates'], [['Thiram', 'thiram']])
        self.assertEqual(
            result['ingredient_spellings_per_pc_code'], {'079801': ['Thiram', 'Thirram', 'thiram']}
        )

    def test_ingredient_near_misses_against_the_reference(self):
        # Reference keys are norm()ed names, as in reference/ingredients.json.
        reference = {'thiram': {'name': 'Thiram'}, 'captan': {'name': 'Captan'}}
        result = audit(
            catalog(
                product('1-1', 'A', ingredients=[('Thiram', '1'), ('Thirram', '2'), ('Zinc', '3')]),
                reference=reference,
            ),
            {'registrants': []},
        )
        self.assertEqual(result['ingredients_without_reference'], 2)
        self.assertEqual(
            result['ingredient_near_misses'],
            [{'name': 'Thirram', 'reference': 'Thiram', 'distance': 1}],
        )

    def test_report_renders_every_section(self):
        text = report(audit(catalog(product('1-1', 'A')), {'registrants': []}))
        self.assertIn('Name audit: 1 EPA registrant spellings shown as 1 names.', text)
        self.assertIn('Registrants that may be one company', text)
        self.assertIn('Ingredient near-misses', text)


class CommandTests(unittest.TestCase):
    def test_runs_on_the_published_catalog_and_exits_zero(self):
        out = io.StringIO()
        with patch.object(sys, 'argv', ['name_audit.py']), contextlib.redirect_stdout(out):
            self.assertEqual(name_audit.main(), 0)
        self.assertIn('Name audit:', out.getvalue())

    def test_findings_do_not_change_the_exit_code(self):
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d) / 'catalog.json'
            path.write_text(
                json.dumps(
                    catalog(product('1-1', 'Gowan Company'), product('2-1', 'Gowan Seedtech'))
                )
            )
            out = io.StringIO()
            with (
                patch.object(sys, 'argv', ['name_audit.py', '--catalog', str(path)]),
                contextlib.redirect_stdout(out),
            ):
                self.assertEqual(name_audit.main(), 0)
        self.assertIn('same leading word "gowan"', out.getvalue())


if __name__ == '__main__':
    unittest.main()
