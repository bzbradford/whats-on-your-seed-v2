"""Stream EPA's APPRIL public XLSX export; never execute workbook SQL or macros.
The source SITES column is a list of EPA-indexed uses, not a per-site approval flag.
"""

import collections
import copy
import datetime as dt
import hashlib
import html
import pathlib
import re
import sys
import zipfile
from contextlib import closing
from dataclasses import dataclass, field
from xml.etree import ElementTree as ET

from catalog import now
from names import NOT_SUPPLIED, clean_products
from reference import INGREDIENTS, LABEL_FILES, SCOPE, base_regno, norm, regno, valid_date

NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
SOURCE_URL = 'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx'
# Every column the code reads: a renamed one must fail, not publish blanks.
REQUIRED = {
    'REG_NUM',
    'REG_TYPE',
    'PRODUCT_NAME',
    'COMPANY_NAME',
    'STATUS_GROUP',
    'STATUS',
    'STATUS_DESC',
    'STATUS_DT',
    'AIS',
    'SITES',
    'PEST_CAT',
    'MAX_LABEL_DT',
    'SIGNAL_WORD',
    'RUP_FLAG',
    'RUP_REASON',
    'LABEL_NAMES',
    'TRANSFER_HISTORY',
    'PESTICIDE_TYPE',
    'USE_TYPE',
    'FIRST_REG_DT',
    'PESTS',
    'PHYS_FORM',
    'USE_PATTERN',
    'ABNS',
}
SITE_PATTERNS = [
    (s, re.compile(r'(?:^|,\s*)' + re.escape(s).replace(r'\ ', r'\s+') + r'(?=,|$)', re.I))
    for s in SCOPE['sites']
]
# Stored-grain products are out of scope and reviewed by hand (scope.json): a product
# with a seed-treatment site that also lists one of these grain or seed storage sites must
# be in `excluded_registrations` or `kept_storage_products` (a distributor record follows
# its base registration); any other is reported as unreviewed in the import audit.
STORAGE_SITE = re.compile(
    r'^(?:stored (?:grain|seeds?|crop seed|seed grain|cotton seed|soybeans?|soybean seed|wheat'
    r'|corn|barley|oats|rye|rice|sorghum|oilseeds|canola|flax seed|sunflower seed'
    r'|safflower seed|mustard seed|rapeseed|peanuts|beans|peas)\b'
    r'|triticale \(stored\)|corn \(storage areas\)'
    r'|grain (?:bins|elevators?|storage areas|silos)|granaries|bagged grain)',
    re.I,
)
EXCLUDED_REGISTRATIONS = {e['registration_number']: e for e in SCOPE['excluded_registrations']}
KEPT_STORAGE = {e['registration_number']: e for e in SCOPE['kept_storage_products']}


def storage_sites(text):
    """The grain or seed storage sites in an EPA SITES value (commas inside parentheses
    belong to the site name)."""
    sites = (s.strip() for s in re.split(r',\s*(?![^()]*\))', text or ''))
    return [s for s in sites if s and STORAGE_SITE.search(s)]


def reviewed_entry(entries, rid):
    """The scope entry for a registration or, for a distributor record, its base."""
    return entries.get(rid) or entries.get(base_regno(rid))


AI_END = re.compile(r'\s+\((\d{6})/([^)]*)\)\s*-\s*\(([\d.]*)%\)\s*(?:,\s*|$)')


def excel_date(value, date1904=False):
    if not str(value).strip():
        return None
    try:
        number = float(value)
        if number < 1 or number > 200000:
            raise ValueError('Excel date out of range')
        return (
            (
                (dt.datetime(1904, 1, 1) if date1904 else dt.datetime(1899, 12, 30))
                + dt.timedelta(days=number)
            )
            .date()
            .isoformat()
        )
    except (ValueError, OverflowError):
        return valid_date(value)


def cell_value(cell, strings):
    kind = cell.get('t')
    if kind == 'inlineStr':
        return ''.join(t.text or '' for t in cell.iter(NS + 't'))
    v = cell.find(NS + 'v')
    value = v.text if v is not None and v.text else ''
    if kind == 's':
        return strings[int(value)]
    if kind == 'e':
        raise ValueError('Workbook contains an error cell')
    if cell.find(NS + 'f') is not None:
        raise ValueError('Formula cells are not expected in the EPA data export')
    return value


def rows(path):
    """Yield metadata, then (Excel row number, column-keyed dict). Validate full XML."""
    with zipfile.ZipFile(path) as z:
        if sum(i.file_size for i in z.infolist()) > 3 * 1024**3:
            raise ValueError('Workbook expanded size exceeds limit')
        wb = ET.fromstring(z.read('xl/workbook.xml'))
        sheets = wb.find(NS + 'sheets')
        target = next(
            (s for s in sheets if s.get('name') == 'ACTIVE_REGISTRATIONS5_PUBLIC_V'), None
        )
        if target is None:
            raise ValueError('Expected APPRIL registration sheet is missing; review schema')
        rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
        rid = target.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')
        sheet = next(r.get('Target') for r in rels if r.get('Id') == rid)
        sheet = sheet.lstrip('/') if sheet.startswith('/') else 'xl/' + sheet
        strings = []
        if 'xl/sharedStrings.xml' in z.namelist():
            for s in ET.fromstring(z.read('xl/sharedStrings.xml')):
                strings.append(''.join(t.text or '' for t in s.iter(NS + 't')))
        core = ET.fromstring(z.read('docProps/core.xml'))
        created = core.find('{http://purl.org/dc/terms/}created')
        created = created.text if created is not None else None
        props = wb.find(NS + 'workbookPr')
        date1904 = props is not None and props.get('date1904') in ('true', '1')
        yield {'sheet': target.get('name'), 'workbook_created_at': created, 'date1904': date1904}
        with z.open(sheet) as f:
            # Stream using stdlib; clear row nodes to keep memory bounded.
            context = ET.iterparse(f, events=('start', 'end'))
            data = None
            expected_last = None
            last_row = 0
            count = 0
            for event, e in context:
                if event == 'start' and e.tag == NS + 'sheetData':
                    data = e
                elif event == 'end' and e.tag == NS + 'dimension':
                    expected_last = int(re.search(r'(\d+)$', e.get('ref')).group(1))
                elif event == 'end' and e.tag == NS + 'row':
                    rownum = int(e.get('r'))
                    if rownum != last_row + 1:
                        raise ValueError('Missing or nonsequential row in EPA export')
                    values = {re.sub(r'\d', '', c.get('r')): cell_value(c, strings) for c in e}
                    yield rownum, values
                    last_row = rownum
                    count += 1
                    if data is not None:
                        data.clear()
            if not count or (expected_last is not None and last_row != expected_last):
                raise ValueError('Workbook row count does not match its declared extent')


def parse_ingredients(text):
    if not text.strip():
        return [], False
    result = []
    position = 0
    for m in AI_END.finditer(text):
        name = text[position : m.start()].strip(' ,\r\n')
        if not name:
            raise ValueError('Missing active ingredient name')
        percent = float(m.group(3)) if m.group(3) else None
        if percent is not None and not 0 < percent <= 100:
            raise ValueError('Invalid active ingredient concentration')
        result.append(
            {'name': name, 'percent': percent, 'pc_code': m.group(1), 'cas': m.group(2) or None}
        )
        position = m.end()
    if text[position:].strip(' ,\r\n') or not result:
        raise ValueError('Unparsed text in EPA AIS column')
    if sum(a['percent'] or 0 for a in result) > 100.01:
        raise ValueError('Total active ingredient concentration exceeds 100%')
    return result, True


def selected_sites(text):
    if 'seed treatment' not in norm(text):
        return []
    return [s for s, p in SITE_PATTERNS if p.search(text.strip())]


PPLS = 'https://www3.epa.gov/pesticides/chem_search/ppls/'
LABEL_FILE = re.compile(r'(\d{6})-(\d{5})-(\d{8})\.pdf')
# TRANSFER_HISTORY: "51036-236 (11/02/2006) -> 66330-354 (05/26/2021) -> 70506-485", the
# earlier numbers with the date each was given up, then the current one.
TRANSFERRED_FROM = re.compile(r'(\d{1,6}-\d{1,5}) \(\d{2}/\d{2}/\d{4}\)')


def former_registrations(history, registration):
    """The earlier numbers of this Section 3 registration in its own transfer history; none
    unless the history ends at this registration."""
    *earlier, current = [x.strip() for x in str(history or '').split('->')]
    if current != registration:
        return set()
    # Other kinds of number ("9-G", "9-E") have no PPLS file name to match.
    matches = (TRANSFERRED_FROM.fullmatch(x) for x in earlier)
    return {regno(m.group(1)) for m in matches if m} - {registration}


def safety_fields(raw, registration, date_end, supplemental_only=None):
    """Keep product-row hazards distinct from base-linked ingredient evidence.

    The label link is the newest PPLS file that holds a full label, filed under this exact
    registration or a former number of it (EPA leaves a transferred registration's older
    files under the old number); `label_registration` is that former number, when used.
    Files reviewed as supplemental-only (reference/label-files.json) are skipped for
    the link but listed in `supplemental_labels` when newer than the chosen label.
    """
    if supplemental_only is None:
        supplemental_only = LABEL_FILES['supplemental_only']
    word = str(raw.get('SIGNAL_WORD') or '').strip()
    normalized = word.upper()
    recognized = normalized in ('DANGER', 'WARNING', 'CAUTION', 'NONE')
    rup = str(raw.get('RUP_FLAG') or '').strip().upper()
    # Use only filenames actually supplied for this exact Section 3 registration.
    # Never synthesize a distributor label from its base registration.
    labels = []  # (date, filed under this number, filename, number it is filed under)
    if raw.get('REG_TYPE') == 'Sec3' and len(registration.split('-')) == 2:
        former = former_registrations(raw.get('TRANSFER_HISTORY'), registration)
        for filename in str(raw.get('LABEL_NAMES') or '').split(','):
            filename = filename.strip()
            m = LABEL_FILE.fullmatch(filename)
            if not m:
                continue
            filed_as = '-'.join(str(int(x)) for x in m.group(1, 2))
            if filed_as != registration and filed_as not in former:
                continue
            try:
                date = dt.datetime.strptime(m.group(3), '%Y%m%d').date().isoformat()
            except ValueError:
                continue
            if date <= date_end:
                labels.append((date, filed_as == registration, filename, filed_as))
    full = [x for x in labels if x[2] not in supplemental_only]
    label = max(full) if full else None
    supplemental = sorted(
        (x for x in set(labels) if x[2] in supplemental_only and (label is None or x > label)),
        reverse=True,
    )
    label_as = label[3] if label and label[3] != registration else None
    filed = 'former-registration' if label_as else 'exact-registration'
    # EPA puts "N" on every distributor record, whatever its base is, so there it says
    # nothing; the raw value is kept.
    flags = {'Y': True} if raw.get('REG_TYPE') == 'DP' else {'Y': True, 'N': False}
    fields = {
        'signal_word': normalized if recognized else None,
        'signal_word_raw': word,
        'signal_word_state': 'reported-none'
        if normalized == 'NONE'
        else 'reported'
        if recognized
        else 'unrecognized'
        if word
        else 'missing',
        'restricted_use': flags.get(rup),
        'restricted_use_raw': rup,
        'restricted_use_reason': str(raw.get('RUP_REASON') or '').strip(),
        'basis': 'EPA product row; current label not reviewed',
        'label_url': PPLS + label[2] if label else None,
        'label_date': label[0] if label else None,
        'label_basis': (
            f'Latest {filed} filename listed in the workbook'
            if label and not supplemental
            else f'Latest {filed} full label listed in the workbook; newer supplemental-only labeling listed separately'
            if label
            else 'No exact-registration label filename available'
        ),
    }
    if label_as:
        fields['label_registration'] = label_as
    if supplemental:
        # Only present when there is something to list, so unaffected products are unchanged.
        fields['supplemental_labels'] = [
            {
                'url': PPLS + name,
                'date': date,
                'description': supplemental_only[name].get('description', 'Supplemental labeling'),
                **({} if own else {'registration': filed_as}),
            }
            for date, own, name, filed_as in supplemental
        ]
    return fields


PURPOSE_FROM_ROW = 'EPA product row'
PURPOSE_FROM_BASE = 'Related EPA base registration'
PURPOSE_FROM_REFERENCE = 'Reviewed ingredient reference; EPA lists no pest category'
PURPOSE_NOT_SUPPLIED = (
    'Not supplied: EPA lists no pest category and no ingredient has a reviewed purpose'
)


def product_purposes(raw, base, ais):
    """A product's EPA pest categories, its purposes and where the purposes came from.

    EPA's PEST_CAT on the row, else (a distributor row read with its base's ingredients)
    the base's; when EPA lists none, the reviewed purposes of its ingredients
    (`Unclassified` for an ingredient without one), else just `Unclassified`. The basis
    says which, so a purpose is never presented as EPA's when it isn't."""

    def split(text):
        return [x.strip() for x in (text or '').split(',') if x.strip()]

    own = split(raw.get('PEST_CAT'))
    if own:
        return own, list(own), PURPOSE_FROM_ROW
    inherited = split((base or {}).get('PEST_CAT'))
    if inherited:
        return inherited, list(inherited), PURPOSE_FROM_BASE
    reviewed = [INGREDIENTS.get(norm(a['name']), {}).get('purposes') for a in ais]
    if any(reviewed):
        purposes = sorted({x for r in reviewed for x in (r or ['Unclassified'])})
        return [], purposes, PURPOSE_FROM_REFERENCE
    return [], ['Unclassified'], PURPOSE_NOT_SUPPLIED


def inherit_base_types(products):
    """A distributor (DP) record takes the pesticide type of its base registration when
    that base is a published product too. EPA's typing of distributor records is
    unreliable (most Bt-corn seed distributor records say "Biochemical" while their
    base registration is a plant-incorporated protectant). EPA's own value is kept in
    `pesticide_type_raw` (only on the records that differ) and the notes say so.
    Returns how many records inherited a type."""
    by_id = {p['id']: p for p in products}
    inherited = 0
    for p in products:
        if p['record_type'] != 'DP':
            continue
        base = by_id.get(base_regno(p['id']))
        if not base or base['record_type'] != 'Sec3' or not base['pesticide_type']:
            continue
        if base['pesticide_type'] == p['pesticide_type']:
            continue
        raw = p['pesticide_type']
        p['pesticide_type_raw'] = raw
        p['pesticide_type'] = base['pesticide_type']
        p['notes'] += (
            ' Pesticide type: EPA lists this distributor record as '
            + (raw or 'blank')
            + '; the type shown is that of its base registration '
            + base['id']
            + ' ('
            + base['pesticide_type']
            + ').'
        )
        inherited += 1
    return inherited


@dataclass
class Scan:
    """What one pass over the workbook collects."""

    meta: dict
    row_count: int = 0
    status_groups: collections.Counter = field(default_factory=collections.Counter)
    # Section 3 rows by registration number: what a distributor record may take from its base.
    bases: dict = field(default_factory=dict)
    # Active rows with an in-scope site: (row number, row, sites).
    candidates: list = field(default_factory=list)
    matching_rows: int = 0
    # Active distributor rows with no SITES at all, by base registration.
    siteless_distributors: collections.Counter = field(default_factory=collections.Counter)
    # Status of the `tracked` registrations found, for those that left the catalog.
    observations: dict = field(default_factory=dict)


BASE_FIELDS = (
    'REG_NUM',
    'PRODUCT_NAME',
    'STATUS_GROUP',
    'STATUS',
    'AIS',
    'PEST_CAT',
    'PESTICIDE_TYPE',
    'RUP_FLAG',
)


def check_columns(heads):
    if not REQUIRED.issubset(heads.values()):
        raise ValueError(
            'APPRIL columns missing: ' + ', '.join(sorted(REQUIRED - set(heads.values())))
        )
    if len(set(heads.values())) != len(heads):
        raise ValueError('Duplicate APPRIL column headers')


def observe(scan, raw, rownum, sites, tracked):
    """Record the EPA status of a tracked registration."""
    # Unrelated inactive/distributor rows can lack a usable EPA number. Only match known
    # identities here; in-scope rows still undergo strict registration validation.
    try:
        rid = regno(raw['REG_NUM'])
    except ValueError:
        return
    if rid not in tracked:
        return
    if rid in scan.observations:
        raise ValueError('Duplicate tracked EPA registration: ' + rid)
    scan.observations[rid] = {
        'registration_number': rid,
        'found': True,
        'status_group': raw['STATUS_GROUP'],
        'epa_status': raw.get('STATUS'),
        'epa_status_description': raw.get('STATUS_DESC'),
        'status_date': excel_date(raw.get('STATUS_DT', ''), scan.meta['date1904']),
        'source_row': rownum,
        'reason': 'Inactive in EPA export'
        if raw['STATUS_GROUP'] == 'Inactive'
        else 'No matching seed-treatment site'
        if not sites
        else 'Outside current catalog scope',
    }


def count_siteless_distributor(scan, raw):
    if raw['STATUS_GROUP'] != 'Active' or raw.get('REG_TYPE') != 'DP':
        return
    if raw.get('SITES', '').strip():
        return
    try:
        scan.siteless_distributors[base_regno(regno(raw['REG_NUM']))] += 1
    except ValueError:
        pass  # No usable EPA number, so no base to count it under.


def scan_workbook(path, date_end, tracked=frozenset(), progress=False):
    """Read every row once, keeping the in-scope active rows and all base registrations."""
    # Validation can stop iteration early. Explicitly close the generator so its
    # ZIP/XML handles are released before callers replace or remove the export.
    with closing(rows(path)) as stream:
        scan = Scan(meta=next(stream))
        created = scan.meta['workbook_created_at']
        if created and created[:10] > date_end:
            raise ValueError('Workbook creation date is after the selected cutoff')
        heads = None
        for rownum, values in stream:
            if heads is None:
                heads = values
                check_columns(heads)
                continue
            scan.row_count += 1
            raw = {heads[k]: v for k, v in values.items() if k in heads}
            if raw.get('STATUS_GROUP') not in ('Active', 'Inactive'):
                raise ValueError('Unexpected EPA status group; review schema')
            scan.status_groups[raw['STATUS_GROUP']] += 1
            if raw.get('REG_TYPE') == 'Sec3':
                scan.bases[regno(raw['REG_NUM'])] = {
                    **{k: raw.get(k, '') for k in BASE_FIELDS},
                    'source_row': rownum,
                }
            if progress and scan.row_count % 50000 == 0:
                print(f'Read {scan.row_count:,} EPA rows…', file=sys.stderr, flush=True)
            sites = selected_sites(raw.get('SITES', ''))
            if tracked:
                observe(scan, raw, rownum, sites, tracked)
            count_siteless_distributor(scan, raw)
            if not sites:
                continue
            scan.matching_rows += 1
            if raw['STATUS_GROUP'] == 'Active':
                scan.candidates.append((rownum, raw, sites))
    return scan


def exclusion(raw, rid, rownum, status_date, date_end):
    """The audit entry of an in-scope row that is not published, or None."""
    if status_date > date_end:
        return {
            'registration_number': rid,
            'reason': 'Status date after cutoff',
            'source_row': rownum,
        }
    excluded_by = reviewed_entry(EXCLUDED_REGISTRATIONS, rid)
    if not excluded_by:
        return None
    base = excluded_by['registration_number']
    return {
        'registration_number': rid,
        'name': raw['PRODUCT_NAME'],
        'reason': 'Stored-grain product excluded'
        + ('' if base == rid else ' (base registration ' + base + ')')
        + ': '
        + excluded_by['reason'],
        'source_row': rownum,
    }


def build_product(raw, rid, rownum, sites, status_date, *, bases, meta, date_end, imported_at):
    """One published product from its EPA row (names and inherited types: read_workbook)."""
    created = meta['workbook_created_at']
    basis = 'EPA product row'
    base = None
    ai_text = raw.get('AIS', '')
    if not ai_text and raw['REG_TYPE'] == 'DP':
        base = bases.get(base_regno(rid))
        if base and base['AIS']:
            ai_text = base['AIS']
            basis = 'Related EPA base registration'
        else:
            basis = 'Not supplied'
    ais, complete = parse_ingredients(ai_text)
    if not complete:
        basis = 'Not supplied'
    if not raw.get('PRODUCT_NAME', '').strip():
        raise ValueError('Missing product name: ' + rid)
    categories, purposes, purpose_basis = product_purposes(raw, base, ais)
    # A distributor row with a blank type, read with its base's ingredients, shows
    # the base's type; mark it as inherit_base_types() does.
    type_from_base = not raw.get('PESTICIDE_TYPE') and bool((base or {}).get('PESTICIDE_TYPE'))
    p = {
        'id': rid,
        'registration_number': rid,
        # Display names are set by names.clean_products() below; the EPA
        # values are kept as provenance (and searched).
        'name': raw['PRODUCT_NAME'],
        'name_raw': raw['PRODUCT_NAME'],
        'registrant': raw.get('COMPANY_NAME') or NOT_SUPPLIED,
        'registrant_raw': raw.get('COMPANY_NAME') or '',
        'aliases': [],
        'alternate_names_raw': raw.get('ABNS', ''),
        'record_type': raw['REG_TYPE'],
        'sites': sites,
        'ingredients': ais,
        'purposes': purposes,
        'pest_categories': categories,
        'pesticide_type': raw.get('PESTICIDE_TYPE') or (base or {}).get('PESTICIDE_TYPE', ''),
        'use_type': raw.get('USE_TYPE') or 'Not supplied',
        'purpose_basis': purpose_basis,
        'ingredient_basis': basis,
        'base_registration': base['REG_NUM'] if base else None,
        'base_product_name': base['PRODUCT_NAME'] if base else None,
        'base_source_row': base['source_row'] if base else None,
        'base_status_group': base['STATUS_GROUP'] if base else None,
        'base_product_ingredients': copy.deepcopy(ais) if base else None,
        'status': 'Active Products',
        'epa_status': raw.get('STATUS'),
        'epa_status_description': raw.get('STATUS_DESC'),
        'status_date': status_date,
        'first_registration_date': excel_date(raw.get('FIRST_REG_DT', ''), meta['date1904']),
        'target_pests_raw': html.unescape(str(raw.get('PESTS') or '')).strip(),
        'target_pests_basis': 'EPA product-wide index; not specific to the selected seed-treatment crop',
        'physical_form': str(raw.get('PHYS_FORM') or '').strip(),
        'use_pattern': str(raw.get('USE_PATTERN') or '').strip(),
        'epa_verified': True,
        'ingredient_quality': 'missing'
        if not ais
        else (
            'base-linked'
            if basis == 'Related EPA base registration'
            else ('partial' if any(a['percent'] is None for a in ais) else 'verified')
        ),
        'notes': 'Active status and seed-treatment sites are reported by the supplied EPA export. Consult the current label for permitted uses.',
        'source': 'EPA APPRIL workbook',
        'source_url': SOURCE_URL,
        'source_updated': None,
        'latest_label_date': excel_date(raw.get('MAX_LABEL_DT', ''), meta['date1904']),
        'source_snapshot_date': created[:10] if created else None,
        'retrieved_at': None,
        'imported_at': imported_at,
        'source_row': rownum,
        'source_sites_note': 'Exact matches in the EPA export SITES column. The export does not provide individual site approval dates or status flags.',
        'greenbook': None,
        'cdms': None,
        'safety': safety_fields(raw, rid, date_end),
    }
    if basis == 'Not supplied':
        p['notes'] += ' Active ingredients are missing from the EPA export.'
    if base and ais:
        p['notes'] += (
            ' Ingredient values come from related base registration '
            + base['REG_NUM']
            + ' because the distributor AIS field is blank. Verify the distributor label; its use claims can be narrower.'
        )
        if base['STATUS_GROUP'] != 'Active':
            p['notes'] += ' Review required: the base registration is not Active in this export.'
    if any(a['percent'] is None for a in ais):
        p['notes'] += ' EPA did not supply all ingredient percentages.'
    if type_from_base:
        p['pesticide_type_raw'] = ''
        p['notes'] += (
            ' Pesticide type: EPA lists this distributor record as blank; the type shown'
            ' is that of its base registration '
            + base['REG_NUM']
            + ' ('
            + p['pesticide_type']
            + ').'
        )
    note_restricted_base(p, bases)
    if p['safety'].get('label_registration'):
        p['notes'] += (
            ' EPA files the linked label under this registration’s former number '
            + p['safety']['label_registration']
            + '.'
        )
    return p


def note_restricted_base(p, bases):
    """Say so on a distributor record whose base registration EPA flags restricted-use (its
    own flag tells nothing: safety_fields)."""
    base = bases.get(base_regno(p['id'])) if p['record_type'] == 'DP' else None
    if not base or base['RUP_FLAG'].strip().upper() != 'Y':
        return
    p['safety']['base_restricted_use'] = True
    p['notes'] += (
        ' Its base registration ' + regno(base['REG_NUM']) + ' is a restricted-use product;'
        ' check the distributor label.'
    )


def out_of_scope(scan, tracked, products, excluded):
    """What the workbook says about each tracked registration that is not published."""
    exclusions = {p['registration_number']: p['reason'] for p in excluded}
    found = []
    for rid in sorted(tracked - {p['id'] for p in products}):
        item = scan.observations.get(
            rid,
            {
                'registration_number': rid,
                'found': False,
                'reason': 'Registration absent from complete export; status not established',
            },
        )
        if rid in exclusions:
            item['reason'] = exclusions[rid]
        found.append(item)
    return found


def build_audit(
    scan,
    products,
    *,
    path,
    digest,
    date_end,
    excluded,
    unreviewed_storage,
    types,
    inherited_types,
    tracked,
):
    """The import audit: counts and exclusions of one run (epa-import-audit.json)."""
    site_counts = collections.Counter(s for p in products for s in p['sites'])
    return {
        **scan.meta,
        'source_file': path.name,
        'sha256': digest,
        'source_url': SOURCE_URL,
        'row_count': scan.row_count,
        'status_group_counts': dict(scan.status_groups),
        'tracked_out_of_scope': out_of_scope(scan, tracked, products, excluded),
        'all_status_matching_site_rows': scan.matching_rows,
        'active_matching_site_rows': len(scan.candidates),
        'published_products': len(products),
        'excluded_records': excluded,
        # Stored-grain review (scope.json): published products listing a grain or seed
        # storage site that neither list covers, and list entries no active row matched.
        'unreviewed_storage_products': unreviewed_storage,
        'stale_storage_entries': sorted(
            (set(EXCLUDED_REGISTRATIONS) | set(KEPT_STORAGE))
            - {base_regno(regno(raw['REG_NUM'])) for _, raw, _ in scan.candidates}
        ),
        'record_type_counts': dict(types),
        # Sold under a published product's registration, but not listed: EPA names no sites
        # for them (the coverage note gives this count).
        'unlisted_distributor_products': sum(
            scan.siteless_distributors[p['id']] for p in products if p['record_type'] == 'Sec3'
        ),
        'counts_by_site': {s: site_counts[s] for s in SCOPE['sites']},
        'status_date_start': None,
        'status_date_end': date_end,
        'min_published_status_date': min(p['status_date'] for p in products),
        'max_published_status_date': max(p['status_date'] for p in products),
        'base_linked_formulations': sum(
            p['ingredient_basis'] == 'Related EPA base registration' for p in products
        ),
        'inherited_pesticide_types': inherited_types,
        'base_status_conflicts': sum(
            bool(p['base_registration']) and p['base_status_group'] != 'Active' for p in products
        ),
        'missing_formulation_products': sum(not p['ingredients'] for p in products),
        'missing_percent_products': sum(
            any(a['percent'] is None for a in p['ingredients']) for p in products
        ),
        'distinct_ingredients': len({a['pc_code'] for p in products for a in p['ingredients']}),
        'first_registration_dates': sum(bool(p['first_registration_date']) for p in products),
        'product_pest_indexes': sum(bool(p['target_pests_raw']) for p in products),
        'signal_word_counts': dict(
            collections.Counter(p['safety']['signal_word'] or 'NOT_SUPPLIED' for p in products)
        ),
        'restricted_use_products': sum(p['safety']['restricted_use'] is True for p in products),
        'missing_restricted_use_products': sum(
            p['safety']['restricted_use'] is None for p in products
        ),
        'exact_registration_label_links': sum(
            bool(p['safety']['label_url']) and 'label_registration' not in p['safety']
            for p in products
        ),
        'former_registration_label_links': sum(
            'label_registration' in p['safety'] for p in products
        ),
        'complete_for_uploaded_workbook': True,
        'currency_note': 'Workbook creation metadata is shown as provenance; it does not prove that the file is the latest EPA release or that every source field was current on that date.',
    }


def read_workbook(path, date_end, progress=False, tracked=(), imported_at=None):
    """(products, audit) from an EPA workbook. `imported_at` is the run's timestamp,
    stamped on every product (default: now)."""
    valid_date(date_end)
    imported_at = imported_at or now()
    path = pathlib.Path(path)
    with path.open('rb') as source:
        digest = hashlib.file_digest(source, 'sha256').hexdigest()
    tracked = {regno(x) for x in tracked}
    scan = scan_workbook(path, date_end, tracked, progress)
    products = []
    excluded = []
    unreviewed_storage = []
    seen = set()
    for rownum, raw, sites in scan.candidates:
        rid = regno(raw['REG_NUM'])
        if rid in seen:
            raise ValueError('Duplicate active registration in EPA workbook: ' + rid)
        seen.add(rid)
        status_date = excel_date(raw.get('STATUS_DT', ''), scan.meta['date1904'])
        if status_date is None:
            raise ValueError('Missing EPA status date: ' + rid)
        skipped = exclusion(raw, rid, rownum, status_date, date_end)
        if skipped:
            excluded.append(skipped)
            continue
        storage = storage_sites(raw.get('SITES', ''))
        if storage and not reviewed_entry(KEPT_STORAGE, rid):
            unreviewed_storage.append(
                {
                    'registration_number': rid,
                    'name': raw['PRODUCT_NAME'],
                    'storage_sites': storage,
                    'source_row': rownum,
                }
            )
        products.append(
            build_product(
                raw,
                rid,
                rownum,
                sites,
                status_date,
                bases=scan.bases,
                meta=scan.meta,
                date_end=date_end,
                imported_at=imported_at,
            )
        )
    if not products:
        raise ValueError('No in-scope active products; prior catalog retained')
    # Counted in workbook order, before sorting.
    types = collections.Counter(p['record_type'] for p in products)
    clean_products(products)
    inherited_types = inherit_base_types(products)
    products.sort(key=lambda p: (norm(p['name']), p['id']))
    audit = build_audit(
        scan,
        products,
        path=path,
        digest=digest,
        date_end=date_end,
        excluded=excluded,
        unreviewed_storage=unreviewed_storage,
        types=types,
        inherited_types=inherited_types,
        tracked=tracked,
    )
    return products, audit
