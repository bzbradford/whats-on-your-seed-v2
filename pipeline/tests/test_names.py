import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from names import (
    ALIASES,
    CASING,
    alias_index,
    clean_products,
    clean_space,
    company_display,
    loose_key,
    product_display,
    registrant_groups,
)

NO_ALIASES = {'registrants': []}


class CompanyDisplayTests(unittest.TestCase):
    def test_spacing(self):
        self.assertEqual(
            clean_space('  Agrotecnologias  Naturales S.L. '), 'Agrotecnologias Naturales S.L.'
        )
        self.assertEqual(company_display('Hughes Hybrids,Inc.'), 'Hughes Hybrids, Inc.')
        self.assertEqual(
            company_display('Four Star Seed North ,Inc.'), 'Four Star Seed North, Inc.'
        )
        # A comma before a lone letter is EPA's typo for an apostrophe; leave it.
        self.assertEqual(clean_space('Prime Farm Seed,S Inc'), 'Prime Farm Seed,S Inc')
        self.assertEqual(clean_space('Smartstax\x93\x93 Enlist'), 'Smartstax Enlist')

    def test_legal_suffixes(self):
        self.assertEqual(company_display('Albaugh, Llc'), 'Albaugh, LLC')
        self.assertEqual(company_display('Albaugh, Llc.'), 'Albaugh, LLC')
        self.assertEqual(company_display('Agway, Inc'), 'Agway, Inc.')
        self.assertEqual(company_display('Bioworks, Inc.'), 'BioWorks, Inc.')
        self.assertEqual(company_display('Fine Agrochemicals, Ltd'), 'Fine Agrochemicals, Ltd.')
        self.assertEqual(company_display('Repar Corp'), 'Repar Corp.')
        self.assertEqual(company_display('Ch Biotech R&D Co., Ltd.'), 'CH Biotech R&D Co., Ltd.')
        # Dotted forms are kept as EPA wrote them.
        self.assertEqual(company_display('Psa Genetics L.L.C.'), 'PSA Genetics L.L.C.')
        self.assertEqual(company_display('Valent U.S.A. Llc'), 'Valent U.S.A. LLC')
        # Words that merely contain a suffix are untouched.
        self.assertEqual(company_display('Southern States Coop'), 'Southern States Coop')
        self.assertEqual(company_display('Conklin Co., Inc.'), 'Conklin Co., Inc.')

    def test_acronyms_words_and_possessives(self):
        cases = {
            'Basf Agricultural Solutions Us, Llc': 'BASF Agricultural Solutions US, LLC',
            'Upl Na, Inc.': 'UPL NA, Inc.',
            'Fmc Corporation': 'FMC Corporation',
            'Amvac Chemical Corporation': 'AMVAC Chemical Corporation',
            'Lg Seeds, Inc.': 'LG Seeds, Inc.',
            'Janssen Pmp': 'Janssen PMP',
            'Icl-Ip America, Inc.': 'ICL-IP America, Inc.',
            'Bayer Cropscience, Llc': 'Bayer CropScience, LLC',
            "Beck'S Superior Hybrids": "Beck's Superior Hybrids",
            "Adler'S Seeds Inc": "Adler's Seeds Inc.",
            "O'Brien Farms, Inc.": "O'Brien Farms, Inc.",
            "Land O' Lakes, Croplan Genetics Seed": "Land O' Lakes, Croplan Genetics Seed",
            'Icorn.Com': 'icorn.com',
            'Sumitomo Biorational Company, Llc, D/B/A Mgk': 'Sumitomo Biorational Company, LLC, d/b/a MGK',
            'Makhteshim Agan Of North America, Inc.': 'Makhteshim Agan of North America, Inc.',
            'Clorox Co., The': 'Clorox Co., The',
            'The Andersons, Inc.': 'The Andersons, Inc.',
            'Syngenta Seeds, Llc - Field Crops - Nafta': 'Syngenta Seeds, LLC - Field Crops - NAFTA',
        }
        for raw, shown in cases.items():
            self.assertEqual(company_display(raw), shown, raw)

    def test_only_casing_and_spacing_change(self):
        for raw in ('Albaugh, Llc.', 'Hughes Hybrids,Inc.', 'Icorn.Com', 'Agway, Inc'):
            shown = company_display(raw)
            self.assertEqual(loose_key(shown), loose_key(raw))

    def test_missing_name(self):
        self.assertEqual(company_display(''), 'Not supplied')
        self.assertEqual(company_display('   '), 'Not supplied')

    def test_idempotent(self):
        for raw in ('Basf Agricultural Solutions Us Llc', "Beck'S", 'Agway, Inc', 'Albaugh, Llc.'):
            once = company_display(raw)
            self.assertEqual(company_display(once), once)


class ProductDisplayTests(unittest.TestCase):
    def test_formulation_codes(self):
        cases = {
            'Maxim 4fs': 'Maxim 4FS',
            'Apron Xl Ls': 'Apron XL LS',
            'Bifenthrin 4l St': 'Bifenthrin 4L ST',
            'Ax Myclo 19.7ec Ag': 'Ax Myclo 19.7EC Ag',
            'Acephate 97 Wdg': 'Acephate 97 WDG',
            'Laredo Ec ': 'Laredo EC',
            # Not formulation codes: left alone.
            'Mon 102133 Sc Nematicide Seed Treatment': 'Mon 102133 SC Nematicide Seed Treatment',
            'T-22g Planter Box': 'T-22g Planter Box',
            '59122xmon810': '59122xmon810',
            'Acceleron 26fi Fungicide': 'Acceleron 26fi Fungicide',
            'Metalaxyl 4lb Sc': 'Metalaxyl 4lb SC',
        }
        for raw, shown in cases.items():
            self.assertEqual(product_display(raw), shown, raw)

    def test_brands_possessives_and_minor_words(self):
        self.assertEqual(
            product_display("Lg Seed Hybrids Containing Monsanto'S Yieldgard"),
            "LG Seed Hybrids Containing Monsanto's YieldGard",
        )
        self.assertEqual(product_display(' Smartstax Pro Enlist '), 'SmartStax Pro Enlist')
        self.assertEqual(product_display('Poncho/Votivo'), 'Poncho/VOTiVO')
        self.assertEqual(
            product_display('Karate Insecticide With Zeon Technology'),
            'Karate Insecticide with Zeon Technology',
        )
        # A trailing minor word is a truncated EPA name; keep its capital.
        self.assertEqual(product_display('Intego Suite Cereals Of'), 'Intego Suite Cereals Of')
        # Company suffixes other than LLC are left as written inside product names.
        self.assertEqual(
            product_display("Wyckoff Hybrids, Inc Hybrids Containing Monsanto'S Yieldgard"),
            "Wyckoff Hybrids, Inc Hybrids Containing Monsanto's YieldGard",
        )

    def test_reference_lists_are_well_formed(self):
        for key in ('acronyms', 'formulation_codes', 'formulation_suffixes_after_number'):
            values = CASING[key]
            self.assertEqual(values, sorted(values), key)
            self.assertEqual(len(values), len({v.casefold() for v in values}), key)
            self.assertTrue(all(v == v.upper() for v in values), key)
        self.assertEqual(CASING['words'], sorted(CASING['words'], key=str.casefold))
        words = {w.casefold() for w in CASING['words']} | {a.casefold() for a in CASING['acronyms']}
        self.assertEqual(len(words), len(CASING['words']) + len(CASING['acronyms']))
        for key, shown in CASING['legal_suffixes'].items():
            self.assertEqual(key, key.casefold())
            self.assertEqual(shown.rstrip('.').casefold(), key)


class GroupingTests(unittest.TestCase):
    def test_loose_key(self):
        self.assertEqual(loose_key('Albaugh, Llc.'), loose_key('Albaugh, Llc'))
        self.assertEqual(
            loose_key('Basf Agricultural Solutions Us Llc'),
            loose_key('BASF Agricultural Solutions US, LLC'),
        )
        self.assertEqual(loose_key('Psa Genetics L.L.C.'), 'psa genetics llc')
        self.assertEqual(
            loose_key('Miller Chemical & Fertilizer'), 'miller chemical and fertilizer'
        )
        self.assertNotEqual(
            loose_key('Novozymes Bioag, Inc.'), loose_key('Novozymes Biologicals, Inc.')
        )

    def test_loose_groups_share_the_most_used_spelling(self):
        raw = ['Basf Agricultural Solutions Us Llc'] * 2 + [
            'Basf Agricultural Solutions Us, Llc'
        ] * 3
        names = registrant_groups(raw, NO_ALIASES)
        self.assertEqual(set(names.values()), {'BASF Agricultural Solutions US, LLC'})
        # Ties go to the alphabetically first spelling, so the result is stable.
        names = registrant_groups(['X Seed Llc', 'X Seed, Llc'], NO_ALIASES)
        self.assertEqual(set(names.values()), {'X Seed LLC'})

    def test_different_words_never_merge_without_review(self):
        raw = ['Novozymes Bioag, Inc.', 'Novozymes Biologicals, Inc.', 'Syngenta Seeds, Llc']
        names = registrant_groups(raw, NO_ALIASES)
        self.assertEqual(len(set(names.values())), 3)

    def test_alias_entries_merge_and_set_the_display_name(self):
        aliases = {
            'registrants': [
                {
                    'match': ['Novozymes Bioag, Inc.', 'Novozymes Biologicals, Inc.'],
                    'display': 'Novozymes',
                    'reason': 'test',
                }
            ]
        }
        names = registrant_groups(
            ['Novozymes Bioag, Inc.', 'NOVOZYMES BIOLOGICALS INC', 'Other'], aliases
        )
        self.assertEqual(names['Novozymes Bioag, Inc.'], 'Novozymes')
        self.assertEqual(names['NOVOZYMES BIOLOGICALS INC'], 'Novozymes')
        self.assertEqual(names['Other'], 'Other')

    def test_bad_alias_files_are_rejected(self):
        with self.assertRaises(ValueError):
            registrant_groups(['A'], {'registrants': [{'match': ['A'], 'display': 'A'}]})
        twice = {'match': ['A Llc'], 'display': 'A', 'reason': 'r'}
        with self.assertRaises(ValueError):
            registrant_groups(['A'], {'registrants': [twice, dict(twice, display='B')]})

    def test_clean_products_keeps_raw_values(self):
        products = [
            {'name_raw': 'Maxim 4fs ', 'registrant_raw': 'Albaugh, Llc.'},
            {'name_raw': 'Maxim Xl', 'registrant_raw': 'Albaugh, Llc'},
            {'name_raw': 'Thing', 'registrant_raw': ''},
        ]
        clean_products(products, NO_ALIASES)
        self.assertEqual([p['name'] for p in products], ['Maxim 4FS', 'Maxim XL', 'Thing'])
        self.assertEqual(
            [p['registrant'] for p in products], ['Albaugh, LLC', 'Albaugh, LLC', 'Not supplied']
        )
        self.assertEqual(products[0]['registrant_raw'], 'Albaugh, Llc.')
        self.assertEqual(products[0]['name_raw'], 'Maxim 4fs ')


class AliasFileTests(unittest.TestCase):
    """reference/registrant-aliases.json: hand-reviewed, so check its shape strictly."""

    def test_entries_are_reviewed_and_unambiguous(self):
        index = alias_index()  # raises on a spelling listed twice or a missing reason
        self.assertTrue(ALIASES['registrants'])
        displays = [e['display'] for e in ALIASES['registrants']]
        self.assertEqual(len(displays), len(set(displays)))
        for entry in ALIASES['registrants']:
            self.assertEqual(set(entry), {'match', 'display', 'reason'})
            self.assertGreaterEqual(len(entry['match']), 2, entry['display'])
            self.assertIn('Reviewed', entry['reason'])
            # The display name is a cleaned spelling, not a new name.
            self.assertEqual(company_display(entry['display']), entry['display'])
            for raw in entry['match']:
                self.assertIs(index[loose_key(raw)], entry)

    def test_reviewed_groups_apply(self):
        names = registrant_groups(
            ['Albaugh, Llc', 'Albaugh, Llc.', 'Basf Agricultural Solutions Us Llc']
        )
        self.assertEqual(names['Albaugh, Llc'], 'Albaugh, LLC')
        self.assertEqual(names['Albaugh, Llc.'], 'Albaugh, LLC')
        # Pinned even when the no-comma spelling is the only one seen.
        self.assertEqual(
            names['Basf Agricultural Solutions Us Llc'], 'BASF Agricultural Solutions US, LLC'
        )


if __name__ == '__main__':
    unittest.main()
