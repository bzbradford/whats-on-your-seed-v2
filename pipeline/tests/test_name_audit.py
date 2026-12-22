import contextlib
import io
import json
import pathlib
import random
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import name_audit
from name_audit import audit, company_number, report, storage_report, typo_distance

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
        self.assertEqual(typo_distance('kitten', 'sitting'), 3)
        self.assertEqual(typo_distance('', 'abc'), 3)
        self.assertEqual(typo_distance('same', 'same'), 0)

    def test_limit_stops_early(self):
        self.assertEqual(typo_distance('abcdef', 'uvwxyz', limit=2), 3)
        self.assertEqual(typo_distance('a', 'abcdefgh', limit=2), 3)
        self.assertEqual(typo_distance('kitten', 'sitting', limit=3), 3)

    def test_the_limit_never_changes_a_distance_within_it(self):
        rng = random.Random(7)
        for _ in range(2000):
            a = ''.join(rng.choice('abc') for _ in range(rng.randint(0, 8)))
            b = ''.join(rng.choice('abc') for _ in range(rng.randint(0, 8)))
            full = typo_distance(a, b)
            for limit in range(4):
                self.assertEqual(typo_distance(a, b, limit), min(full, limit + 1), (a, b, limit))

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

    def test_pairs_kept_separate_are_not_candidates(self):
        products = catalog(
            product('73314-1', 'Novozymes BioAg, Inc.'),
            product('70127-1', 'Novozymes Biologicals, Inc.'),
            product('72330-1', 'Anderson Seeds'),
            product('72881-1', 'The Andersons, Inc.'),
        )
        kept = [
            {'companies': ['73314', '70127'], 'reason': 'Reviewed.'},
            {'companies': ['5813', '67619'], 'reason': 'Clorox pair.'},
        ]
        result = audit(products, {'registrants': [], 'kept_separate': kept})
        self.assertEqual(
            [tuple(d['name'] for d in c['names']) for c in result['registrant_candidates']],
            [('Anderson Seeds', 'The Andersons, Inc.')],
        )
        # An entry whose companies have no products is reported for cleanup.
        self.assertEqual(
            result['alias_issues'],
            [
                'kept_separate entry partly stale (no products from EPA co. 5813, 67619): Clorox pair.'
            ],
        )

    def test_storage_report(self):
        text = storage_report(
            {
                'unreviewed_storage_products': [
                    {
                        'registration_number': '1-2',
                        'name': 'Bin Guard',
                        'storage_sites': ['Stored Grain'],
                    }
                ],
                'stale_storage_entries': ['3-4'],
            }
        )
        self.assertIn('not reviewed', text)
        self.assertIn('  1-2 "Bin Guard": Stored Grain', text)
        self.assertIn('no active EPA row (remove): 3-4', text)
        self.assertIn(': none', storage_report({}))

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

    def test_unused_reference_entries(self):
        reference = {
            'fludioxonil': {'name': 'Fludioxonil'},
            'broflanilide': {'name': 'Broflanilide'},
        }
        cat = catalog(
            product('1-1', 'A', ingredients=[('Fludioxonil', '110207'), ('Natamycin', '1')]),
            reference=reference,
        )
        cat['label_specs'] = {
            'records': [{'registration_number': '1-1'}, {'registration_number': '2-2'}]
        }
        overrides = {
            'natamycin': {'name': 'Natamycin'},
            'gone': {'name': 'Gone'},
        }
        refs = {'1-1': {}, '3-3': {}}
        unused = audit(cat, NO_ALIASES, None, overrides, refs)['unused_reference']
        self.assertEqual(
            unused,
            {
                'ingredients': ['Broflanilide'],
                'ingredient_type_overrides': ['Gone'],
                'label_specs': ['2-2'],
                'source_references': ['3-3'],
            },
        )
        text = report(audit(cat, NO_ALIASES, None, overrides, refs))
        self.assertIn('Reviewed ingredients (ingredients.json) no product lists', text)
        self.assertIn('  Broflanilide', text)
        self.assertIn('registrations not in the catalog: 1\n  3-3', text)

    def test_type_disagreements_and_unknown_epa_types(self):
        def one(number, name, kind):
            p = product(number, 'A', ingredients=[(name, '1')])
            return {**p, 'record_type': 'Sec3', 'pesticide_type': kind}

        cat = catalog(
            one('1-1', 'Novelgenus inventus', 'Microbial'),
            one('1-2', 'Fludioxonil', 'Conventional Chemical'),
            one('1-3', 'Natamycin', 'Biochemical'),
            one('1-4', 'Thing', 'Brand New Type'),
        )
        result = audit(cat, NO_ALIASES, None, {'natamycin': {'name': 'Natamycin'}}, {})
        self.assertEqual(
            result['type_disagreements'],
            [{'name': 'Novelgenus inventus', 'rule': 'Conventional chemical', 'epa': 'Microbial'}],
        )
        self.assertEqual(result['unknown_epa_types'], [('Brand New Type', 1)])
        text = report(result)
        self.assertIn('rules say Conventional chemical, EPA says Microbial', text)
        self.assertIn('"Brand New Type" (1 products)', text)

    def test_report_renders_every_section(self):
        text = report(audit(catalog(product('1-1', 'A')), {'registrants': []}))
        self.assertIn('Name audit: 1 EPA registrant spellings shown as 1 names.', text)
        self.assertIn('Registrants that may be one company', text)
        self.assertIn('Ingredient near-misses', text)
        self.assertIn('Possible typos', text)
        self.assertIn("misspell their registrant's name", text)
        self.assertIn('Odd punctuation', text)


NO_ALIASES = {'registrants': []}


def corrections(*entries, not_typos=()):
    return {
        'corrections': [
            {'field': f, 'match': m, 'replace': r, 'reason': 'r'} for f, m, r in entries
        ],
        'not_typos': list(not_typos),
    }


def seeds(n, word='Hybrids'):
    """n products whose names use `word`, so it counts as common."""
    return [product(f'9-{i}', f'Co {i}', name=f'Seed {i} {word}') for i in range(n)]


class TypoAuditTests(unittest.TestCase):
    def test_typo_distance_counts_a_swap_as_one_edit(self):
        self.assertEqual(typo_distance('hyrbid', 'hybrid'), 1)
        self.assertEqual(typo_distance('hyrbid', 'hybrid', limit=1), 1)
        self.assertEqual(typo_distance('hyrbid', 'hybird', limit=1), 2)
        self.assertEqual(typo_distance('monsnato', 'monsanto'), 1)
        self.assertEqual(typo_distance('kitten', 'sitting'), 3)

    def test_rare_words_close_to_common_ones(self):
        result = audit(
            catalog(
                *seeds(12),
                product('1-1', 'Porter Hybrios, Inc.'),
                product('1-2', 'Wellman', name='Wellman Hydrids'),
                product('1-3', 'Icorn', name='Icorn Hybrid'),  # plural pair, short: not flagged
            ),
            NO_ALIASES,
            corrections(),
        )
        found = {c['word']: c for c in result['typo_candidates']}
        self.assertEqual(set(found), {'hybrios', 'hydrids'})
        self.assertEqual(found['hybrios']['like'], ['hybrids'])
        self.assertEqual(found['hydrids']['examples'], ['Wellman Hydrids'])

    def test_reviewed_words_are_not_listed(self):
        result = audit(
            catalog(*seeds(12), product('1-1', 'Porter Hybrios, Inc.')),
            NO_ALIASES,
            corrections(not_typos=['hybrios']),
        )
        self.assertEqual(result['typo_candidates'], [])

    def test_product_names_that_misspell_their_registrant(self):
        result = audit(
            catalog(
                product('1-1', 'Knisely Hybrids Company', name='Kinsely Hybrids Co.'),
                product('1-2', 'Adler Seeds', name='Adler Seeds Hybrids'),
                product('1-3', 'Steyer Farms', name='Stine Hybrids'),
            ),
            NO_ALIASES,
            corrections(),
        )
        self.assertEqual(
            result['registrant_mismatches'],
            [{'name': 'Kinsely Hybrids Co.', 'registrant': 'Knisely Hybrids Company'}],
        )

    def test_odd_punctuation(self):
        result = audit(
            catalog(
                product('1-1', 'Generic Crop Science, LCC', name='Bifenthrin ST (Seed Treatment'),
                product('1-2', 'Prime Farm Seed,S Inc', name='Clothianidin 48% FS_'),
                product('1-3', 'A, Inc.', name="Bi0-Trek, Clarks's"),
                product('1-4', 'B, LLC', name="Bay2000 (Red), Beck's A2103.01"),
            ),
            NO_ALIASES,
            corrections(),
        )
        self.assertEqual(
            {x['issue'] for x in result['punctuation_oddities']},
            {
                'unbalanced parenthesis',
                'stray underscore',
                'digit 0 inside a word',
                'doubled possessive',
                'comma glued to a letter',
                'legal form misspelled',
            },
        )
        texts = {x['text'] for x in result['punctuation_oddities']}
        self.assertNotIn("Bay2000 (Red), Beck's A2103.01", texts)

    def test_correction_entries_are_counted_from_the_epa_spelling(self):
        p = product('1-1', 'Porter Hybrids, Inc.', 'Porter Hybrios, Inc.', name='Porter Hybrids')
        p['name_raw'] = 'Porter Hybrids'
        result = audit(
            catalog(p),
            NO_ALIASES,
            corrections(
                ('registrant', 'Porter Hybrios', 'Porter Hybrids'),
                ('name', 'Gone Typo', 'Gone'),
            ),
        )
        c = result['corrections']
        self.assertEqual((c['entries'], c['products']), (2, 1))
        self.assertEqual(
            c['stale'],
            [{'field': 'name', 'match': 'Gone Typo', 'replace': 'Gone', 'products': 0}],
        )
        text = report(result)
        self.assertIn('2 entries, 1 products shown with a corrected name', text)
        self.assertIn('match nothing (stale: EPA fixed it, or the name is gone): 1', text)
        self.assertIn('name: "Gone Typo" -> "Gone"', text)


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
