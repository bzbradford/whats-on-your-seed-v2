"""Ingredient type rules against every ingredient the catalog and the fixture name."""

import collections
import gzip
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from ingredient_types import OVERRIDES, classify, ingredient_types
from reference import INGREDIENT_TYPES as TYPES
from reference import load_ingredient_type_overrides as load_overrides
from reference import norm

ROOT = pathlib.Path(__file__).resolve().parents[1]
# EPA product type -> ingredient type, for the agreement check.
EPA_TYPE = {
    'Plant-Incorp. Protectant': 'Plant-incorporated protectant',
    'Conventional Chemical': 'Conventional chemical',
    'Antimicrobial': 'Conventional chemical',
    'Microbial': 'Microbial',
    'Biochemical': 'Biochemical',
}


def catalogs():
    yield json.loads((ROOT.parent / 'public/data/catalog.json').read_text(encoding='utf-8'))
    yield json.loads(
        gzip.decompress((ROOT / 'tests/fixtures/catalog-2026-10-19.json.gz').read_bytes())
    )


class IngredientTypeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.names = sorted(
            {a['name'] for c in catalogs() for p in c['products'] for a in p['ingredients']}
        )
        # EPA types of the single-ingredient Section 3 products naming each ingredient.
        cls.single = collections.defaultdict(set)
        for c in catalogs():
            for p in c['products']:
                if p['record_type'] == 'Sec3' and len(p['ingredients']) == 1:
                    cls.single[p['ingredients'][0]['name']].add(EPA_TYPE[p['pesticide_type']])

    def test_every_ingredient_gets_one_of_the_four_types(self):
        self.assertGreater(len(self.names), 150)
        for name in self.names:
            kind, basis = classify(name)
            self.assertIn(kind, TYPES, name)
            self.assertTrue(basis.startswith(('Rule: ', 'Reviewed: ')), name)

    def test_agrees_with_epa_on_single_ingredient_registrations(self):
        """Where EPA types a single-ingredient Section 3 product, the ingredient type agrees
        (EPA's Antimicrobial products are conventional chemicals here)."""
        checked = 0
        for name, epa in self.single.items():
            if len(epa) != 1 or norm(name) in OVERRIDES:
                continue
            checked += 1
            self.assertEqual(classify(name)[0], next(iter(epa)), name)
        self.assertGreater(checked, 100)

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

    def test_overrides_are_reviewed_and_in_use(self):
        names = {norm(n) for n in self.names}
        for key, item in load_overrides().items():
            self.assertIn(key, names, 'stale override: ' + item['name'])
            self.assertIn(item['type'], TYPES)
            self.assertTrue(item['reason'])
            self.assertEqual(classify(item['name'])[1], 'Reviewed: ' + item['reason'])

    def test_published_map(self):
        m = ingredient_types(['Fludioxonil', ' fludioxonil ', 'Bacillus firmus strain I-1582'])
        self.assertEqual(list(m), ['bacillus firmus strain i-1582', 'fludioxonil'])
        self.assertEqual(m['fludioxonil']['type'], 'Conventional chemical')
        self.assertEqual(m['bacillus firmus strain i-1582']['type'], 'Microbial')
