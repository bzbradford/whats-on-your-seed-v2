"""The hand-curated inputs in reference/*.json: one loader per file, each checked for
shape before anything uses it, plus the identity helpers every module shares
(`ROOT`, `norm`, `regno`, `base_regno`, `valid_date`, `source_url`).

Every reference file is a JSON object with `_about` (what it is and how to edit it;
never published) and `schema_version` (checked here; published only by
label-specs.json, whose published copy has always carried it). Keyed files
(ingredients.json, source-references.json) hold those two keys beside their entries.

Standard library only.
"""

import datetime as dt
import json
import pathlib
import re
import urllib.parse
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).resolve().parent
REFERENCE = ROOT / 'reference'
SCHEMA_VERSION = 1
META_KEYS = ('_about', 'schema_version')


def norm(s):
    """Case- and spacing-insensitive key ("Metalaxyl-M " -> "metalaxyl-m")."""
    return re.sub(r'\s+', ' ', str(s).strip()).casefold()


def regno(value):
    """A validated EPA registration number without leading zeros ("000100-01648" -> "100-1648")."""
    s = str(value).strip()
    if not re.fullmatch(r'\d{1,6}-\d{1,5}(?:-\d{1,6})?', s):
        raise ValueError('Invalid EPA registration number')
    return '-'.join(str(int(x)) for x in s.split('-'))


def base_regno(registration):
    """The base (Section 3) registration of a distributor number: "5905-491-38167" -> "5905-491"."""
    return '-'.join(registration.split('-')[:2])


def valid_date(s):
    if not isinstance(s, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', s):
        raise ValueError('Expected ISO date YYYY-MM-DD')
    dt.date.fromisoformat(s)
    return s


def source_url(value, hosts=None):
    p = urllib.parse.urlparse(str(value))
    if p.scheme != 'https' or not p.hostname or p.username or p.password:
        raise ValueError('Source link must use HTTPS without embedded credentials')
    if hosts and p.hostname not in hosts:
        raise ValueError('Unexpected source domain')
    return value


def load_json(name, path=None, keep_version=False):
    """reference/<name> (or `path`) without its `_about`; `schema_version` must be 1 and is
    dropped too unless `keep_version`."""
    path = pathlib.Path(path or REFERENCE / name)
    data = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(data, dict):
        raise ValueError(name + ' must be a JSON object')
    version = data.get('schema_version', SCHEMA_VERSION)
    if version != SCHEMA_VERSION:
        raise ValueError(f'{name}: unsupported schema_version {version!r}')
    drop = ('_about',) if keep_version else META_KEYS
    return {k: v for k, v in data.items() if k not in drop}


def _require(ok, message):
    if not ok:
        raise ValueError(message)


def _strings(value, where, nonempty=False):
    _require(
        isinstance(value, list)
        and all(isinstance(x, str) and x.strip() for x in value)
        and (value or not nonempty),
        where + ': expected a list of nonempty strings',
    )
    return value


# --- scope.json -------------------------------------------------------------------------


def load_scope(path=None):
    """Catalog scope: the EPA site names that count as seed treatment uses, the reviewed
    stored-grain lists (`excluded_registrations`, `kept_storage_products`: Section 3
    registration numbers, each with a name and a reason, none in both lists), and the
    timezone of the run date."""
    scope = load_json('scope.json', path)
    where = 'scope.json'
    sites = _strings(scope.get('sites'), where + ' sites', nonempty=True)
    _require(len(set(sites)) == len(sites), where + ': duplicate site')
    seen = set()
    for key in ('excluded_registrations', 'kept_storage_products'):
        entries = scope.get(key)
        _require(isinstance(entries, list), f'{where}: expected {key}')
        for entry in entries:
            number = entry.get('registration_number') if isinstance(entry, dict) else None
            _require(
                isinstance(number, str)
                and re.fullmatch(r'\d+-\d+', number)
                and entry.get('name')
                and entry.get('reason'),
                f'{where} {key}: entries need a Section 3 registration_number, name and reason: '
                + str(entry),
            )
            _require(number not in seen, f'{where}: {number} listed twice')
            seen.add(number)
    try:
        ZoneInfo(scope.get('timezone'))
    except Exception as exc:
        raise ValueError(where + ': unknown timezone') from exc
    if scope.get('status_date_start') is not None:
        valid_date(scope['status_date_start'])
    return scope


# --- ingredients.json -------------------------------------------------------------------


def load_ingredient_reference(path=None):
    """The reviewed ingredient classifications, keyed by normalised EPA name. Each entry
    lists its `purposes` (["Fungicide", "Nematicide"]); the published entry also has
    `purpose`, the purposes joined with " / ", for app copies that read the single string
    (an older standalone file polling the published catalog)."""
    reference = load_json('ingredients.json', path)
    published = {}
    for key, entry in reference.items():
        _require(
            isinstance(entry, dict) and isinstance(entry.get('name'), str) and entry['name'],
            'Ingredient reference without a name: ' + key,
        )
        purposes = entry.get('purposes')
        if not purposes or not all(isinstance(p, str) and p.strip() for p in purposes):
            raise ValueError('Ingredient reference without purposes: ' + key)
        published[key] = {'name': entry['name'], 'purpose': ' / '.join(purposes), **entry}
    return published


# --- education.json ---------------------------------------------------------------------

EDUCATION_LISTS = {
    'treatments': ('type', 'purpose', 'compare', 'limit', 'source_ids'),
    'signals': ('word', 'meaning', 'note'),
    'bmps': ('title', 'text', 'source_ids'),
    'sources': ('id', 'title', 'url'),
}


def load_education(path=None):
    """The Treatment guide's reviewed text, published as is. `source_ids` must name a
    listed source."""
    education = load_json('education.json', path)
    valid_date(education.get('reviewed_on'))
    for key, fields in EDUCATION_LISTS.items():
        items = education.get(key)
        _require(isinstance(items, list) and items, 'education.json ' + key + ': expected a list')
        for item in items:
            _require(
                isinstance(item, dict) and all(f in item for f in fields),
                f'education.json {key}: each entry needs {", ".join(fields)}',
            )
    ids = {s['id'] for s in education['sources']}
    for s in education['sources']:
        source_url(s['url'])
    for key in ('treatments', 'bmps'):
        for item in education[key]:
            unknown = set(item['source_ids']) - ids
            _require(not unknown, f'education.json {key}: unknown source ids {sorted(unknown)}')
    return education


# --- label-files.json -------------------------------------------------------------------

LABEL_FILE_NAME = re.compile(r'\d{6}-\d{5}-\d{8}\.pdf')


def load_label_files(path=None):
    """PPLS files reviewed as supplemental labeling only: {"supplemental_only": {filename:
    {reviewed_on, description}}}."""
    files = load_json('label-files.json', path, keep_version=True)
    entries = files.get('supplemental_only')
    _require(isinstance(entries, dict), 'label-files.json: expected supplemental_only')
    for name, entry in entries.items():
        where = 'label-files.json ' + name
        _require(LABEL_FILE_NAME.fullmatch(name), where + ': expected an exact PPLS filename')
        _require(isinstance(entry, dict), where + ': expected an object')
        valid_date(entry.get('reviewed_on'))
        _require(isinstance(entry.get('description', ''), str), where + ': description is text')
    return files


# --- label-specs.json -------------------------------------------------------------------


def load_label_specs(path=None):
    """Reviewed label extracts for the comparison matrix. EPA imports keep references;
    label content is never inferred."""
    data = load_json('label-specs.json', path, keep_version=True)
    if data.get('schema_version') != 1 or not isinstance(data.get('records'), list):
        raise ValueError('Invalid label-specification reference')
    seen = set()
    for r in data['records']:
        rid = regno(r['registration_number'])
        if rid in seen:
            raise ValueError('Duplicate label specification')
        seen.add(rid)
        source_url(r['source_url'], {'www3.epa.gov'})
        for field in ('label_date', 'reviewed_on', 'review_due'):
            valid_date(r[field])
        if not r['label_date'] <= r['reviewed_on'] <= r['review_due']:
            raise ValueError('Invalid label review dates')
        if not r.get('composition') or not r.get('crop') or not r.get('pages'):
            raise ValueError('Label identity and scope required')
        for a in r['composition']:
            if len(a['pc_code']) != 6 or not a['pc_code'].isdigit() or not 0 < a['percent'] <= 100:
                raise ValueError('Invalid label ingredient fingerprint')
        for field in ('targets', 'rate', 'application', 'rei', 'ppe', 'restrictions'):
            if not isinstance(r.get(field), str) or not r[field].strip():
                raise ValueError('Label extract field missing: ' + field)
    return data


# --- source-references.json -------------------------------------------------------------

SOURCE_REFERENCES = REFERENCE / 'source-references.json'
_DATE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
_REGNO = re.compile(r'^\d+-\d+(?:-\d+)?$')
PROVIDER_URLS = {'greenbook': 'https://www.greenbook.net/', 'cdms': 'https://www.cdms.net/'}


def load_source_references(path=None):
    """Reviewed Greenbook/CDMS links by registration number, checked for shape.

    {"<reg no>": {"greenbook": {name, source_url, retrieved_at, source_updated, warnings},
                  "cdms": {source_url, retrieved_at, source_updated, documents, warnings}}}
    """
    path = pathlib.Path(path or SOURCE_REFERENCES)
    if not path.exists():
        return {}
    refs = load_json('source-references.json', path)
    for rid, entry in refs.items():
        where = 'source-references.json ' + rid
        if not _REGNO.match(rid) or not isinstance(entry, dict) or not entry:
            raise ValueError(where + ': expected a registration number and a nonempty object')
        if set(entry) - set(PROVIDER_URLS):
            raise ValueError(where + ': only greenbook and cdms entries are allowed')
        for key, link in entry.items():
            if not isinstance(link, dict):
                raise ValueError(where + ' ' + key + ': expected an object')
            if not str(link.get('source_url', '')).startswith(PROVIDER_URLS[key]):
                raise ValueError(
                    where + ' ' + key + ': source_url must be on ' + PROVIDER_URLS[key]
                )
            if not _DATE.match(str(link.get('retrieved_at', ''))):
                raise ValueError(where + ' ' + key + ': retrieved_at must be YYYY-MM-DD')
            updated = link.get('source_updated')
            if updated is not None and not _DATE.match(str(updated)):
                raise ValueError(where + ' ' + key + ': source_updated must be YYYY-MM-DD or null')
            if not isinstance(link.get('warnings', []), list):
                raise ValueError(where + ' ' + key + ': warnings must be a list')
            if key == 'greenbook' and not str(link.get('name', '')).strip():
                raise ValueError(where + ' greenbook: name is required')
            if key == 'cdms':
                docs = link.get('documents', [])
                if not isinstance(docs, list) or not all(
                    isinstance(d, dict) and str(d.get('url', '')).startswith(PROVIDER_URLS['cdms'])
                    for d in docs
                ):
                    raise ValueError(where + ' cdms: documents must be CDMS links')
    return refs


# --- ingredient-types.json --------------------------------------------------------------

INGREDIENT_TYPES = (
    'Conventional chemical',
    'Biochemical',
    'Microbial',
    'Plant-incorporated protectant',
)


def load_ingredient_type_overrides(path=None):
    """Reviewed ingredient types, keyed by normalised name: {key: {name, type, reason}}."""
    data = load_json('ingredient-types.json', path)
    overrides = {}
    for item in data['overrides']:
        if item['type'] not in INGREDIENT_TYPES:
            raise ValueError('Unknown ingredient type: ' + item['type'])
        if not item.get('reason'):
            raise ValueError('Ingredient type override without a reason: ' + item['name'])
        key = norm(item['name'])
        if key in overrides:
            raise ValueError('Duplicate ingredient type override: ' + item['name'])
        overrides[key] = item
    return overrides


# --- name-casing.json, registrant-aliases.json, name-corrections.json -------------------

CASING_LISTS = (
    'acronyms',
    'words',
    'minor_words',
    'formulation_codes',
    'formulation_suffixes_after_number',
)


def load_name_casing(path=None):
    """Word lists for display casing (names.py)."""
    casing = load_json('name-casing.json', path)
    for key in CASING_LISTS:
        _strings(casing.get(key), 'name-casing.json ' + key)
    suffixes = casing.get('legal_suffixes')
    _require(
        isinstance(suffixes, dict) and all(isinstance(v, str) for v in suffixes.values()),
        'name-casing.json legal_suffixes: expected {"llc": "LLC", ...}',
    )
    return casing


def check_registrant_aliases(aliases):
    """Each alias entry needs `match` (raw spellings), `display` and `reason`; each
    `kept_separate` entry (optional) two or more EPA company numbers and a `reason`."""
    _require(
        isinstance(aliases.get('registrants'), list),
        'registrant-aliases.json: expected registrants',
    )
    for entry in aliases['registrants']:
        if not entry.get('display') or not entry.get('reason') or not entry.get('match'):
            raise ValueError('Registrant alias entries need match, display and reason')
    for entry in aliases.get('kept_separate', []):
        companies = entry.get('companies')
        if (
            not isinstance(companies, list)
            or len(companies) < 2
            or not all(isinstance(c, str) and c.isdigit() for c in companies)
            or not entry.get('reason')
        ):
            raise ValueError(
                'kept_separate entries need two or more EPA company numbers and a reason: '
                + str(entry)
            )
    return aliases


def load_registrant_aliases(path=None):
    return check_registrant_aliases(load_json('registrant-aliases.json', path))


CORRECTION_FIELDS = ('name', 'registrant')


def check_name_corrections(corrections):
    """Each correction needs a `field` (name or registrant), `match`, a different
    `replace` and a `reason`; a (field, match) pair is listed once."""
    _require(
        isinstance(corrections.get('corrections'), list),
        'name-corrections.json: expected corrections',
    )
    seen = set()
    for entry in corrections['corrections']:
        field, match, replace = entry.get('field'), entry.get('match'), entry.get('replace')
        if field not in CORRECTION_FIELDS:
            raise ValueError(f'Name correction field must be one of {CORRECTION_FIELDS}: {entry}')
        if not match or not replace or not entry.get('reason') or match == replace:
            raise ValueError(
                f'Name corrections need match, replace (different) and reason: {entry}'
            )
        if (field, match) in seen:
            raise ValueError(f'Name correction listed twice: {field} "{match}"')
        seen.add((field, match))
    _strings(corrections.get('not_typos', []), 'name-corrections.json not_typos')
    return corrections


def load_name_corrections(path=None):
    return check_name_corrections(load_json('name-corrections.json', path))


SCOPE = load_scope()
INGREDIENTS = load_ingredient_reference()
EDUCATION = load_education()
LABEL_FILES = load_label_files()
