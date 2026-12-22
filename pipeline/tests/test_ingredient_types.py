"""Ingredient type rules against the frozen fixture. Not the published catalog: a new
ingredient in EPA's data must never block an update (name_audit.py reports those)."""

import gzip
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from ingredient_types import FROM_EPA, classify, epa_ingredient_types, ingredient_types
from name_audit import type_disagreements
from reference import INGREDIENT_TYPES as TYPES
from reference import load_ingredient_type_overrides as load_overrides
from reference import norm

ROOT = pathlib.Path(__file__).resolve().parents[1]


def product(name, kind, record_type='Sec3', others=()):
    return {
        'record_type': record_type,
        'pesticide_type': kind,
        'ingredients': [{'name': n} for n in (name, *others)],
    }


class IngredientTypeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.products = json.loads(
            gzip.decompress((ROOT / 'tests/fixtures/catalog-2026-10-19.json.gz').read_bytes())
        )['products']
        cls.names = sorted({a['name'] for p in cls.products for a in p['ingredients']})

    def test_every_ingredient_gets_one_of_the_four_types(self):
        self.assertGreater(len(self.names), 150)
        for name in self.names:
            kind, basis = classify(name)
            self.assertIn(kind, TYPES, name)
            self.assertTrue(basis.startswith(('Rule: ', 'Reviewed: ')), name)

    def test_agrees_with_epa_on_single_ingredient_registrations(self):
        """Where EPA types a single-ingredient Section 3 product, the ingredient type agrees
        (EPA's Antimicrobial products are conventional chemicals here)."""
        self.assertEqual(type_disagreements(self.products), [])
        self.assertGreater(len(epa_ingredient_types(self.products)), 100)

    def test_an_unknown_genus_takes_epas_type(self):
        name = 'Novelgenus inventus strain X1'
        found = ingredient_types([product(name, 'Microbial')])[norm(name)]
        self.assertEqual(found, {'type': 'Microbial', 'basis': FROM_EPA})
        # Not from a mixture, a distributor record, a disagreement or a type EPA just added.
        for products in (
            [product(name, 'Microbial', others=['Fludioxonil'])],
            [product(name, 'Microbial', 'DP')],
            [product(name, 'Microbial'), product(name, 'Biochemical')],
            [product(name, 'Brand New Type')],
            [product(name, '')],
        ):
            with self.subTest(products=products):
                found = ingredient_types(products)[norm(name)]
                self.assertEqual(found['type'], 'Conventional chemical')
        # A name rule still wins over EPA.
        found = ingredient_types([product('Bacillus firmus', 'Biochemical')])['bacillus firmus']
        self.assertEqual(found['type'], 'Microbial')

    def test_examples(self):
        cases = {
            'Bacillus thuringiensis Cry1F protein and the genetic material necessary for its production (plasmid insert PHI8999) in corn': 'Plant-incorporated protectant',
            'Bacillus thuringiensis Vip3Aa20 protein encoded by vector pNOV1300 in event MIR162 corn (SYN-IR162-4), % dw': 'Plant-incorporated protectant',
            'Bacillus thuringiensis Cry14Ab-1 Crystal Protein as Expressed in Soy bean': 'Plant-incorporated protectant',
            'DvSnf7.1 RNA in corn event MON 95275 (OECD unique identifier MON-95275-7)': 'Plant-incorporated protectant',
            'Bacillus thuringiensis subsp. kurstaki strain EG2348': 'Microbial',
            'Bacillus firmus strain I-1582': 'Microbial',
            'Pythium oligandrum DV 74': 'Microbial',
            'Heat-Killed Burkholderia sp strain A396 cells and spent fermentation media': 'Microbial',
            'Harpin alpha beta protein': 'Biochemical',
            'Flg22-Bt Peptide': 'Biochemical',
            'Lipo-chitooligosaccharide MOR116': 'Biochemical',
            'Extract of Reynoutria sachalinensis': 'Biochemical',
            'Natamycin': 'Biochemical',
            'Fluopyram': 'Conventional chemical',
            'Sodium hypochlorite': 'Conventional chemical',
            'Metalaxyl-M': 'Conventional chemical',
        }
        for name, kind in cases.items():
            self.assertEqual(classify(name)[0], kind, name)

    def test_overrides_are_reviewed_and_win(self):
        for item in load_overrides().values():
            self.assertIn(item['type'], TYPES)
            self.assertTrue(item['reason'])
            self.assertEqual(classify(item['name'])[1], 'Reviewed: ' + item['reason'])

    def test_published_map(self):
        m = ingredient_types(
            [
                product('Fludioxonil', '', others=['Bacillus firmus strain I-1582']),
                product(' fludioxonil ', ''),
            ]
        )
        self.assertEqual(list(m), ['bacillus firmus strain i-1582', 'fludioxonil'])
        self.assertEqual(m['fludioxonil']['type'], 'Conventional chemical')
        self.assertEqual(m['bacillus firmus strain i-1582']['type'], 'Microbial')
