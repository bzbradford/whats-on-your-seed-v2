import pathlib
import re
import sys
import tempfile
import unittest
import zipfile
from types import SimpleNamespace
from unittest.mock import patch
from xml.sax.saxutils import escape

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from appril_workbook import (
    REQUIRED,
    excel_date,
    read_workbook,
    safety_fields,
    selected_sites,
)
from refresh_epa import publish_workbook, run

HEADERS = sorted(REQUIRED)


def column(i):
    s = ''
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


class _FixedTimes:
    """Write entries with a fixed timestamp: the same rows give the same file (and sha256),
    even when two writes straddle a clock tick."""

    def __init__(self, archive):
        self.archive = archive

    def writestr(self, name, data):
        info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        self.archive.writestr(info, data)


def fixture(path, records, headers=HEADERS, created='2026-09-21T11:58:19Z', declared_rows=None):
    rows = [dict(zip(headers, headers, strict=True))] + records
    content = []
    for rowno, r in enumerate(rows, 1):
        cells = ''.join(
            f'<c r="{column(i)}{rowno}" t="inlineStr"><is><t>{escape(str(r.get(h, "")))}</t></is></c>'
            for i, h in enumerate(headers, 1)
        )
        content.append(f'<row r="{rowno}">{cells}</row>')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as archive:
        z = _FixedTimes(archive)
        z.writestr(
            'xl/workbook.xml',
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr date1904="false"/><sheets><sheet name="ACTIVE_REGISTRATIONS5_PUBLIC_V" r:id="rId1"/></sheets></workbook>',
        )
        z.writestr(
            'xl/_rels/workbook.xml.rels',
            '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
        )
        z.writestr(
            'docProps/core.xml',
            f'<properties xmlns:d="http://purl.org/dc/terms/"><d:created>{created}</d:created></properties>',
        )
        z.writestr(
            'xl/worksheets/sheet1.xml',
            f'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:R{declared_rows or len(rows)}"/><sheetData>'
            + ''.join(content)
            + '</sheetData></worksheet>',
        )


def record(**kw):
    return {
        'REG_NUM': '100-1',
        'REG_TYPE': 'Sec3',
        'PRODUCT_NAME': 'Test fixture — not a product',
        'COMPANY_NAME': 'Fixture',
        'STATUS_GROUP': 'Active',
        'STATUS': 'Registered',
        'STATUS_DESC': 'Active - Registered',
        'STATUS_DT': '45000',
        'AIS': 'Metalaxyl (113501/57837-19-1) - (25%), ',
        'SITES': 'Wheat (Seed Treatment), ',
        'PEST_CAT': 'Fungicide',
        'MAX_LABEL_DT': '45517',
        'PESTICIDE_TYPE': 'Conventional Chemical',
        **kw,
    }


class WorkbookTests(unittest.TestCase):
    def test_signal_none_missing_and_unknown_are_distinct(self):
        values = [
            safety_fields({'SIGNAL_WORD': word}, '100-1', '2026-10-19')
            for word in ('Caution', 'None', '', 'unexpected')
        ]
        self.assertEqual(
            [v['signal_word_state'] for v in values],
            ['reported', 'reported-none', 'missing', 'unrecognized'],
        )
        self.assertEqual([v['signal_word'] for v in values], ['CAUTION', 'NONE', None, None])
        self.assertEqual(values[-1]['signal_word_raw'], 'unexpected')
        self.assertTrue(all(v['restricted_use'] is None for v in values))

    def test_hazards_never_inherit_from_base(self):
        p, a = self.parse(
            [
                record(SITES='Apples', SIGNAL_WORD='Danger', RUP_FLAG='Y'),
                record(REG_NUM='100-1-99', REG_TYPE='DP', AIS=''),
            ]
        )
        self.assertEqual(p[0]['ingredient_quality'], 'base-linked')
        self.assertIsNone(p[0]['safety']['signal_word'])
        self.assertIsNone(p[0]['safety']['restricted_use'])
        self.assertEqual(a['signal_word_counts'], {'NOT_SUPPLIED': 1})

    def test_exact_label_filename_and_date_guard(self):
        raw = record(
            LABEL_NAMES='000100-00001-20260920.pdf, 000100-00001-20270101.pdf, 000100-00002-20261001.pdf, ../../evil.pdf, 000100-00001-20260231.pdf',
            SIGNAL_WORD='Warning',
            RUP_FLAG='Y',
            RUP_REASON='Human Hazard',
        )
        s = safety_fields(raw, '100-1', '2026-10-19')
        self.assertTrue(s['label_url'].endswith('/000100-00001-20260920.pdf'))
        self.assertEqual(s['label_date'], '2026-09-20')
        self.assertTrue(s['restricted_use'])
        self.assertEqual(s['restricted_use_reason'], 'Human Hazard')
        raw['REG_TYPE'] = 'DP'
        self.assertIsNone(safety_fields(raw, '100-1-99', '2026-10-19')['label_url'])

    def test_supplemental_only_files_are_listed_not_linked(self):
        raw = record(
            LABEL_NAMES='000100-00001-20200101.pdf, 000100-00001-20240101.pdf, 000100-00001-20250101.pdf, 000100-00001-20230101.pdf'
        )
        supplemental = {
            '000100-00001-20250101.pdf': {'description': 'Supplemental label: new use'},
            '000100-00001-20240101.pdf': {},
            '000100-00001-20200101.pdf': {'description': 'Older supplemental'},
        }
        s = safety_fields(raw, '100-1', '2026-10-19', supplemental)
        # Newest full label wins; only supplemental files newer than it are listed, newest first.
        self.assertTrue(s['label_url'].endswith('/000100-00001-20230101.pdf'))
        self.assertEqual(s['label_date'], '2023-01-01')
        self.assertEqual(
            [(x['date'], x['description']) for x in s['supplemental_labels']],
            [
                ('2025-01-01', 'Supplemental label: new use'),
                ('2024-01-01', 'Supplemental labeling'),
            ],
        )
        self.assertIn('supplemental-only labeling listed separately', s['label_basis'])
        # With no reviewed supplemental files, behaviour is unchanged.
        plain = safety_fields(raw, '100-1', '2026-10-19', {})
        self.assertTrue(plain['label_url'].endswith('/000100-00001-20250101.pdf'))
        self.assertNotIn('supplemental_labels', plain)
        self.assertEqual(
            plain['label_basis'], 'Latest exact-registration filename listed in the workbook'
        )
        # Only supplemental files: no label link, but they are still listed.
        only = safety_fields(
            record(LABEL_NAMES='000100-00001-20250101.pdf'), '100-1', '2026-10-19', supplemental
        )
        self.assertIsNone(only['label_url'])
        self.assertEqual(len(only['supplemental_labels']), 1)

    def test_reviewed_supplemental_list_is_well_formed(self):
        from reference import LABEL_FILES

        self.assertEqual(LABEL_FILES['schema_version'], 1)
        for name, entry in LABEL_FILES['supplemental_only'].items():
            self.assertRegex(name, r'^\d{6}-\d{5}-\d{8}\.pdf$')
            self.assertRegex(entry['reviewed_on'], r'^\d{4}-\d{2}-\d{2}$')
            self.assertTrue(entry['description'])

    def parse(self, records, **kwargs):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / 'epa.xlsx'
            fixture(p, records, **kwargs)
            return read_workbook(p, '2026-10-16')

    def test_active_exact_site_census_and_stored_grain_exclusion(self):
        p, a = self.parse(
            [
                record(),
                record(REG_NUM='100-2', STATUS_GROUP='Inactive'),
                record(REG_NUM='100-3', SITES='Wheat (Grain Storage), '),
                # A reviewed stored-grain product (scope.json excluded_registrations).
                record(REG_NUM='101563-4'),
            ]
        )
        self.assertEqual([r['id'] for r in p], ['100-1'])
        self.assertEqual(a['row_count'], 4)
        self.assertEqual(a['active_matching_site_rows'], 2)
        self.assertEqual(len(a['excluded_records']), 1)
        self.assertTrue(
            a['excluded_records'][0]['reason'].startswith('Stored-grain product excluded: ')
        )

    def test_display_names_keep_the_epa_values(self):
        p, _ = self.parse(
            [
                record(PRODUCT_NAME='Maxim 4fs ', COMPANY_NAME='Albaugh, Llc.'),
                record(REG_NUM='100-2', PRODUCT_NAME='Apron Xl', COMPANY_NAME='Albaugh, Llc'),
                record(REG_NUM='100-3', COMPANY_NAME=''),
            ]
        )
        byid = {x['id']: x for x in p}
        self.assertEqual(byid['100-1']['name'], 'Maxim 4FS')
        self.assertEqual(byid['100-1']['name_raw'], 'Maxim 4fs ')
        self.assertEqual(byid['100-1']['registrant'], 'Albaugh, LLC')
        self.assertEqual(byid['100-1']['registrant_raw'], 'Albaugh, Llc.')
        self.assertEqual(byid['100-2']['registrant'], 'Albaugh, LLC')
        self.assertEqual(byid['100-3']['registrant'], 'Not supplied')
        self.assertEqual(byid['100-3']['registrant_raw'], '')
        # Sorted by the display name.
        self.assertEqual([x['id'] for x in p], ['100-2', '100-1', '100-3'])

    def test_edible_soybeans_comma_and_no_group_expansion(self):
        self.assertEqual(
            selected_sites('Soybeans, Edible (Seed and Pod Vegetable) (Seed Treatment), '),
            ['Soybeans, Edible (Seed and Pod Vegetable) (seed treatment)'],
        )
        self.assertEqual(
            selected_sites('Corn (Sweet) (Seed Treatment), Small Grains (Hay) (Seed Treatment), '),
            [],
        )
        self.assertEqual(selected_sites('  WHEAT   (SEED TREATMENT), '), ['Wheat (seed treatment)'])

    def test_distributor_base_link_preserves_own_sites_and_identity(self):
        p, a = self.parse(
            [
                record(SITES='Apples'),
                record(
                    REG_NUM='100-1-99', REG_TYPE='DP', AIS='', SITES='Soybeans (Seed Treatment), '
                ),
            ]
        )
        self.assertEqual(len(p), 1)
        r = p[0]
        self.assertEqual(r['id'], '100-1-99')
        self.assertEqual(r['base_registration'], '100-1')
        self.assertEqual(r['sites'], ['Soybeans (seed treatment)'])
        self.assertEqual(r['ingredient_quality'], 'base-linked')
        self.assertEqual(r['base_source_row'], 2)

    def test_distributor_takes_its_published_base_type(self):
        trait = record(
            REG_NUM='524-489', PESTICIDE_TYPE='Plant-Incorp. Protectant', PEST_CAT='Insecticide'
        )
        p, a = self.parse(
            [
                trait,
                record(REG_NUM='524-489-1', REG_TYPE='DP', AIS='', PESTICIDE_TYPE='Biochemical'),
                # Same type as its base: unchanged, no raw field.
                record(
                    REG_NUM='524-489-2', REG_TYPE='DP', PESTICIDE_TYPE='Plant-Incorp. Protectant'
                ),
                # Base not published (no seed-treatment site): EPA's value stays.
                record(REG_NUM='100-5', PESTICIDE_TYPE='Microbial', SITES='Apples'),
                record(REG_NUM='100-5-3', REG_TYPE='DP', PESTICIDE_TYPE='Biochemical'),
            ]
        )
        by = {x['id']: x for x in p}
        r = by['524-489-1']
        self.assertEqual(r['pesticide_type'], 'Plant-Incorp. Protectant')
        self.assertEqual(r['pesticide_type_raw'], 'Biochemical')
        self.assertIn('EPA lists this distributor record as Biochemical', r['notes'])
        self.assertIn('base registration 524-489', r['notes'])
        self.assertNotIn('pesticide_type_raw', by['524-489-2'])
        self.assertNotIn('pesticide_type_raw', by['524-489'])
        self.assertEqual(by['100-5-3']['pesticide_type'], 'Biochemical')
        self.assertNotIn('pesticide_type_raw', by['100-5-3'])
        self.assertEqual(a['inherited_pesticide_types'], 1)

    def test_purpose_basis_says_where_purposes_came_from(self):
        p, _ = self.parse(
            [
                record(REG_NUM='100-1'),
                # No EPA pest category: purposes from the reviewed ingredient reference.
                record(REG_NUM='100-2', PEST_CAT=''),
                # Neither: Unclassified, and the basis says nothing was supplied.
                record(
                    REG_NUM='100-3', PEST_CAT='', AIS='Unreviewed thing (999999/1-1-1) - (5%), '
                ),
                # A distributor without ingredients or category: its base's, said so.
                record(REG_NUM='100-1-7', REG_TYPE='DP', AIS='', PEST_CAT=''),
                # A distributor with its own category but its base's ingredients: its own row.
                record(REG_NUM='100-1-8', REG_TYPE='DP', AIS='', PEST_CAT='Insecticide'),
                # Nothing at all (no base, no ingredients): never an empty purpose list.
                record(REG_NUM='100-9-1', REG_TYPE='DP', AIS='', PEST_CAT=''),
            ]
        )
        by = {x['id']: x for x in p}
        self.assertEqual(by['100-1']['purpose_basis'], 'EPA product row')
        self.assertEqual(by['100-2']['purposes'], ['Fungicide'])
        self.assertEqual(by['100-2']['pest_categories'], [])
        self.assertIn('Reviewed ingredient reference', by['100-2']['purpose_basis'])
        self.assertEqual(by['100-3']['purposes'], ['Unclassified'])
        self.assertTrue(by['100-3']['purpose_basis'].startswith('Not supplied'))
        self.assertEqual(by['100-1-7']['purposes'], ['Fungicide'])
        self.assertEqual(by['100-1-7']['purpose_basis'], 'Related EPA base registration')
        self.assertEqual(by['100-1-8']['purpose_basis'], 'EPA product row')
        self.assertEqual(by['100-1-8']['ingredient_basis'], 'Related EPA base registration')
        self.assertEqual(by['100-9-1']['purposes'], ['Unclassified'])
        self.assertTrue(by['100-9-1']['purpose_basis'].startswith('Not supplied'))

    def test_distributor_blank_type_from_its_base_is_marked(self):
        p, _ = self.parse(
            [
                # Base not published (no seed-treatment site), so inherit_base_types()
                # doesn't apply; the row is read with the base's ingredients and type.
                record(REG_NUM='100-5', PESTICIDE_TYPE='Microbial', SITES='Apples'),
                record(REG_NUM='100-5-3', REG_TYPE='DP', AIS='', PESTICIDE_TYPE=''),
            ]
        )
        r = p[0]
        self.assertEqual(r['pesticide_type'], 'Microbial')
        self.assertEqual(r['pesticide_type_raw'], '')
        self.assertIn('EPA lists this distributor record as blank', r['notes'])
        self.assertIn('base registration 100-5 (Microbial)', r['notes'])

    def test_every_column_the_code_reads_is_required(self):
        source = (pathlib.Path(__file__).resolve().parents[1] / 'appril_workbook.py').read_text()
        read = set(re.findall(r"raw(?:\.get\(|\[)'([A-Z_]+)'", source))
        self.assertGreater(len(read), 20)
        self.assertEqual(read - REQUIRED, set())

    def test_a_renamed_column_fails(self):
        for name in ('SIGNAL_WORD', 'RUP_FLAG', 'LABEL_NAMES', 'PESTS', 'TRANSFER_HISTORY'):
            headers = [name + '_NEW' if h == name else h for h in HEADERS]
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, name):
                self.parse([record()], headers=headers)

    def test_label_under_a_former_number(self):
        def fields(files, history, number='29964-53', kind='Sec3'):
            raw = record(REG_TYPE=kind, LABEL_NAMES=files, TRANSFER_HISTORY=history)
            return safety_fields(raw, number, '2026-10-19', {})

        old = '068467-00007-20250101.pdf'
        history = '68467-7 (08/05/2026) -> 29964-53'
        s = fields(old, history)
        self.assertTrue(s['label_url'].endswith('/' + old))
        self.assertEqual((s['label_date'], s['label_registration']), ('2025-01-01', '68467-7'))
        self.assertIn('former-registration', s['label_basis'])
        # Every earlier number of a longer chain counts; the newest file wins.
        s = fields(
            '000051-00236-20011231.pdf, 000066-00354-20130522.pdf',
            '51-236 (11/02/2006) -> 66-354 (05/26/2021) -> 29964-53',
        )
        self.assertEqual(s['label_registration'], '66-354')
        # A file under its own number: no former number, also on the same date.
        s = fields('029964-00053-20250101.pdf, ' + old, history)
        self.assertTrue(s['label_url'].endswith('/029964-00053-20250101.pdf'))
        self.assertNotIn('label_registration', s)
        # Never: no history, another product's history, a number it was transferred to, an
        # unrelated file, a distributor record.
        for args in (
            (old, ''),
            (old, '68467-7 (08/05/2026) -> 29964-54'),
            (old, '29964-53 (08/05/2026) -> 68467-7'),
            ('068467-00008-20250101.pdf', history),
            (old, history, '29964-53-9', 'DP'),
        ):
            with self.subTest(args=args):
                s = fields(*args)
                self.assertIsNone(s['label_url'])
                self.assertNotIn('label_registration', s)

    def test_former_number_is_in_the_notes_and_supplemental_files(self):
        p, a = self.parse(
            [
                record(
                    REG_NUM='29964-53',
                    LABEL_NAMES='068467-00007-20250101.pdf',
                    TRANSFER_HISTORY='68467-7 (08/05/2026) -> 29964-53',
                )
            ]
        )
        self.assertIn('former number 68467-7', p[0]['notes'])
        self.assertEqual(a['former_registration_label_links'], 1)
        self.assertEqual(a['exact_registration_label_links'], 0)
        raw = record(
            LABEL_NAMES='000009-00001-20250101.pdf',
            TRANSFER_HISTORY='9-1 (01/01/2026) -> 100-1',
        )
        s = safety_fields(raw, '100-1', '2026-10-19', {'000009-00001-20250101.pdf': {}})
        self.assertIsNone(s['label_url'])
        self.assertEqual(s['supplemental_labels'][0]['registration'], '9-1')

    def test_distributor_restricted_use_is_not_supplied(self):
        p, a = self.parse(
            [
                record(RUP_FLAG='Y', RUP_REASON='Human Hazard'),
                record(REG_NUM='100-2', RUP_FLAG='N'),
                record(REG_NUM='100-1-9', REG_TYPE='DP', RUP_FLAG='N'),
                record(REG_NUM='100-2-9', REG_TYPE='DP', RUP_FLAG='N'),
                record(REG_NUM='100-2-8', REG_TYPE='DP', RUP_FLAG='Y'),
            ]
        )
        by = {x['id']: x['safety'] for x in p}
        self.assertEqual(
            {i: s['restricted_use'] for i, s in by.items()},
            {'100-1': True, '100-2': False, '100-1-9': None, '100-2-9': None, '100-2-8': True},
        )
        self.assertEqual(by['100-1-9']['restricted_use_raw'], 'N')
        self.assertEqual([i for i, s in by.items() if 'base_restricted_use' in s], ['100-1-9'])
        notes = next(x['notes'] for x in p if x['id'] == '100-1-9')
        self.assertIn('base registration 100-1 is a restricted-use product', notes)
        self.assertEqual(a['missing_restricted_use_products'], 2)

    def test_pest_names_are_unescaped(self):
        p, _ = self.parse([record(PESTS='Damping-off &amp; Root Rot, Stewart&apos;s Wilt')])
        self.assertEqual(p[0]['target_pests_raw'], "Damping-off & Root Rot, Stewart's Wilt")

    def test_siteless_distributors_of_listed_products_are_counted(self):
        def dp(number, **kw):
            return record(REG_NUM=number, REG_TYPE='DP', AIS='', SITES='', **kw)

        p, a = self.parse(
            [
                record(),
                dp('100-1-1'),
                dp('100-1-2'),
                dp('100-1-3', STATUS_GROUP='Inactive'),
                dp('100-7-1'),
                dp('BAD'),
                record(REG_NUM='100-1-4', REG_TYPE='DP', SITES='Apples'),
            ]
        )
        self.assertEqual([x['id'] for x in p], ['100-1'])
        self.assertEqual(a['unlisted_distributor_products'], 2)

    def test_unavailable_formulation_retained_with_visible_uncertainty(self):
        p, a = self.parse([record(REG_NUM='100-8-99', REG_TYPE='DP', AIS='')])
        self.assertEqual(len(p), 1)
        self.assertEqual(p[0]['ingredient_quality'], 'missing')
        self.assertIn('Active ingredients are missing', p[0]['notes'])
        self.assertEqual(a['missing_formulation_products'], 1)

    def test_a_stored_grain_base_excludes_its_distributors(self):
        p, a = self.parse([record(), record(REG_NUM='101563-4-99', REG_TYPE='DP', AIS='')])
        self.assertEqual([x['id'] for x in p], ['100-1'])
        [excluded] = a['excluded_records']
        self.assertEqual(excluded['registration_number'], '101563-4-99')
        self.assertIn('(base registration 101563-4)', excluded['reason'])

    def test_storage_sites_need_review(self):
        storage = 'Wheat (Seed Treatment), Stored Grain, Grain Bins (Empty) (Non-Residual Treatment), Warehouses, '
        p, a = self.parse(
            [
                record(REG_NUM='100-2', SITES=storage),
                # Reviewed and kept (scope.json kept_storage_products), also its distributors.
                record(REG_NUM='264-957', SITES=storage),
                record(REG_NUM='264-957-5', REG_TYPE='DP', SITES=storage),
            ]
        )
        self.assertEqual(len(p), 3)
        self.assertEqual(
            [
                (x['registration_number'], x['storage_sites'])
                for x in a['unreviewed_storage_products']
            ],
            [('100-2', ['Stored Grain', 'Grain Bins (Empty) (Non-Residual Treatment)'])],
        )
        # Every reviewed entry but the one seen is stale in this export.
        self.assertNotIn('264-957', a['stale_storage_entries'])
        self.assertIn('101563-4', a['stale_storage_entries'])

    def test_missing_percentage_not_zero_or_dropped(self):
        p, a = self.parse([record(AIS='Clothianidin (044309/210880-92-5) - (%), ')])
        self.assertIsNone(p[0]['ingredients'][0]['percent'])
        self.assertEqual(p[0]['ingredient_quality'], 'partial')
        self.assertEqual(a['missing_percent_products'], 1)

    def test_registration_and_target_fields_stay_on_own_row(self):
        p, a = self.parse(
            [
                record(
                    FIRST_REG_DT='40000',
                    PESTS='Pest A, Pest B',
                    PHYS_FORM='Flowable',
                    USE_PATTERN='Seed',
                ),
                record(REG_NUM='100-1-99', REG_TYPE='DP', AIS=''),
            ]
        )
        base = next(x for x in p if x['id'] == '100-1')
        child = next(x for x in p if x['id'] == '100-1-99')
        self.assertEqual(base['first_registration_date'], '2009-07-06')
        self.assertNotEqual(base['first_registration_date'], base['status_date'])
        self.assertEqual(base['target_pests_raw'], 'Pest A, Pest B')
        self.assertEqual(base['physical_form'], 'Flowable')
        self.assertIn('product-wide', base['target_pests_basis'])
        self.assertIsNone(child['first_registration_date'])
        self.assertEqual(child['target_pests_raw'], '')
        self.assertEqual(child['physical_form'], '')
        self.assertEqual(a['first_registration_dates'], 1)
        self.assertEqual(a['product_pest_indexes'], 1)

    def test_numeric_dates_and_source_provenance(self):
        p, a = self.parse([record()])
        self.assertEqual(p[0]['status_date'], '2023-03-15')
        self.assertEqual(p[0]['latest_label_date'], '2024-08-13')
        self.assertIsNone(p[0]['source_updated'])
        self.assertIsNone(p[0]['retrieved_at'])
        self.assertEqual(p[0]['source_snapshot_date'], '2026-09-21')
        self.assertEqual(excel_date('1', True), '1904-01-02')

    def test_schema_and_incomplete_extent_fail_closed(self):
        for kw in ({'headers': [h for h in HEADERS if h != 'STATUS_DT']}, {'declared_rows': 8}):
            with self.assertRaises(ValueError):
                self.parse([record()], **kw)

    def test_bad_ingredient_and_duplicate_registration_abort(self):
        for records in ([record(AIS='Unparsed chemical')], [record(), record()]):
            with self.assertRaises(ValueError):
                self.parse(records)

    def test_creation_date_guard(self):
        with self.assertRaises(ValueError):
            self.parse([record()], created='2027-01-01T00:00:00Z')

    def test_failed_download_retains_previous_publication(self):
        with tempfile.TemporaryDirectory() as d:
            out = pathlib.Path(d) / 'catalog.json'
            out.write_text('last valid catalog')
            args = SimpleNamespace(workbook=None, output=str(out))
            with patch(
                'refresh_epa.download_workbook', side_effect=OSError('fixture download failure')
            ):
                self.assertEqual(run(args), 1)
            self.assertEqual(out.read_text(), 'last valid catalog')
            self.assertEqual(sorted(x.name for x in out.parent.iterdir()), ['catalog.json'])

    def test_older_workbook_cannot_replace_newer(self):
        p, a = self.parse([record()])
        with tempfile.TemporaryDirectory() as d:
            args = SimpleNamespace(output=str(pathlib.Path(d) / 'catalog.json'))
            publish_workbook(p, a, args)
            before = pathlib.Path(args.output).read_bytes()
            a['workbook_created_at'] = '2026-08-01T00:00:00Z'
            with self.assertRaises(ValueError):
                publish_workbook(p, a, args)
            self.assertEqual(before, pathlib.Path(args.output).read_bytes())

    def test_unrelated_invalid_identity_does_not_break_status_tracking(self):
        # Moved from the removed record_store tests: tracking previously published
        # registrations must not trip over unrelated malformed rows.
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d) / 'source.xlsx'
            rows = [record(REG_NUM='100-' + str(i)) for i in range(1, 6)]
            rows.append(
                record(REG_NUM='INVALID', REG_TYPE='DP', STATUS_GROUP='Inactive', SITES='Apples')
            )
            fixture(path, rows)
            products, _ = read_workbook(path, '2026-10-19', tracked=['100-1'])
            self.assertEqual(len(products), 5)
            # A matching active row still fails the original strict validation.
            rows[-1].update(STATUS_GROUP='Active', SITES=rows[0]['SITES'])
            fixture(path, rows)
            with self.assertRaisesRegex(ValueError, 'registration number'):
                read_workbook(path, '2026-10-19', tracked=['100-1'])

    def test_tracked_registration_leaving_scope_is_observed(self):
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d) / 'source.xlsx'
            rows = [record(REG_NUM='100-' + str(i)) for i in range(1, 6)]
            rows[0].update(
                STATUS_GROUP='Inactive', STATUS='Cancelled', STATUS_DESC='Cancelled fixture'
            )
            fixture(path, rows)
            products, audit = read_workbook(path, '2026-10-19', tracked=['100-1'])
            self.assertNotIn('100-1', {p['id'] for p in products})
            observed = {x['registration_number']: x for x in audit['tracked_out_of_scope']}
            self.assertIn('100-1', observed)


if __name__ == '__main__':
    unittest.main()
