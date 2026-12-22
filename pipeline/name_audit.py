"""Report possible name duplicates in a published catalog, for manual review.

A port of v1's fuzzy analysis (scripts/build-data.js): alias audit, loose
duplicates and edit-distance near-misses, extended to registrants and product
names. It only reports: nothing here changes the catalog, and findings never
fail a job. Decide each candidate by hand; record reviewed registrant merges (and pairs
kept separate) in reference/registrant-aliases.json, casing fixes in reference/name-casing.json, and
typo fixes (or words checked and found correct) in reference/name-corrections.json.
It also lists ingredients whose type by name disagrees with EPA's, and reference entries no published product uses (reviewed ingredients,
ingredient type overrides, label extracts, saved Greenbook/CDMS links).

    uv run python name_audit.py                 # the committed public/data/catalog.json
    uv run python name_audit.py --catalog FILE

The weekly data job prints this report to its run summary when it publishes.
"""

import argparse
import collections
import itertools
import json
import pathlib
import re
import sys

from ingredient_types import EPA_TYPE, classify, epa_ingredient_types
from names import ALIASES, CORRECTIONS, alias_index, correction_rules, display_names, loose_key
from reference import ROOT, load_ingredient_type_overrides, load_source_references, norm

# Dropped for the "same name apart from the legal form" comparison.
LEGAL_WORDS = {
    'a',
    'co',
    'company',
    'corp',
    'corporation',
    'inc',
    'incorporated',
    'lcc',
    'llc',
    'lp',
    'ltd',
    'limited',
    'of',
    'the',
}
# Too common to suggest that two registrants are related.
GENERIC_WORDS = {
    'ag',
    'agri',
    'agricultural',
    'america',
    'bio',
    'chemical',
    'corn',
    'crop',
    'farm',
    'farms',
    'genetics',
    'great',
    'hybrid',
    'hybrids',
    'international',
    'national',
    'products',
    'seed',
    'seeds',
    'solutions',
    'united',
}


def typo_distance(a, b, limit=None):
    """Optimal string alignment distance: Levenshtein, plus swapping two adjacent letters
    counts as one edit ("Hyrbid" / "Hybrid"). With `limit`, any value above it is
    returned as limit + 1 (and the work stops early)."""
    if a == b:
        return 0
    if limit is not None and abs(len(a) - len(b)) > limit:
        return limit + 1
    before, previous = None, list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        current = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cost = a[i - 1] != b[j - 1]
            current[j] = min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                current[j] = min(current[j], before[j - 2] + 1)
        # A cell is at least the previous row's minimum or the one before's plus one, so
        # once both are past the limit every later row is too.
        if limit is not None and min(current) > limit and min(previous) >= limit:
            return limit + 1
        before, previous = previous, current
    return previous[-1] if limit is None else min(previous[-1], limit + 1)


# Typo check: a word used in at most RARE products that is one edit (two for long words)
# from a word used in at least COMMON products and RATIO times as many. Tuned on the
# 2026-11 catalog, where it found "Hybrios", "Hydrids", "Monsant", "Yielgard" and similar.
TYPO_RARE = 5
TYPO_COMMON = 10
TYPO_RATIO = 5
TYPO_MIN_LENGTH = 5


def words(text):
    return {w.casefold() for w in re.findall(r'[A-Za-z]+', text)}


def plural_pair(a, b):
    """'chemical' / 'chemicals': the same word, not a typo."""
    short, long_ = sorted((a, b), key=len)
    return long_ in (short + 's', short + 'es')


def typo_candidates(products, not_typos=()):
    """Rare words that look like misspellings of common ones, with example names."""
    uses = collections.defaultdict(set)
    examples = collections.defaultdict(set)
    for i, p in enumerate(products):
        for field in ('name', 'registrant'):
            for w in words(p[field]):
                uses[w].add(i)
                examples[w].add(p[field])
    count = {w: len(ids) for w, ids in uses.items()}
    common = [w for w, n in count.items() if n >= TYPO_COMMON]
    found = []
    for w, n in sorted(count.items()):
        if n > TYPO_RARE or len(w) < TYPO_MIN_LENGTH or w in not_typos:
            continue
        limit = 1 if len(w) <= 7 else 2
        like = [
            c
            for c in common
            if count[c] >= TYPO_RATIO * n
            and abs(len(c) - len(w)) <= limit
            and not plural_pair(w, c)
            and typo_distance(w, c, limit) <= limit
        ]
        if like:
            found.append(
                {
                    'word': w,
                    'uses': n,
                    'like': sorted(like, key=lambda c: -count[c]),
                    'examples': sorted(examples[w])[:3],
                }
            )
    return found


def registrant_mismatches(products, not_typos=()):
    """Product names whose leading word misspells a word of their registrant's name
    ("Kinsely Hybrids …" by "Knisely Hybrids Company"). Distributor records often lead
    with the company name."""
    found = set()
    for p in products:
        first = re.match(r'[A-Za-z]+', p['name'])
        if not first or len(first.group(0)) < TYPO_MIN_LENGTH:
            continue
        w = first.group(0).casefold()
        company = words(p['registrant'])
        if w in company or w in not_typos:
            continue
        if any(len(c) >= TYPO_MIN_LENGTH and typo_distance(w, c, 1) <= 1 for c in company):
            found.add((p['name'], p['registrant']))
    return [{'name': n, 'registrant': r} for n, r in sorted(found)]


ODD_PUNCTUATION = [
    ('unbalanced parenthesis', lambda s: s.count('(') != s.count(')')),
    ('stray underscore', lambda s: '_' in s),
    ('digit 0 inside a word', lambda s: bool(re.search(r'[A-Za-z]{2}0(?![A-Za-z0-9])', s))),
    ('doubled possessive', lambda s: bool(re.search(r"s's\b", s))),
    ('comma glued to a letter', lambda s: bool(re.search(r',[A-Za-z]\b', s))),
    ('legal form misspelled', lambda s: bool(re.search(r',\s*(?:In|LCC|Ic|Inv|Lc)\b', s))),
]


def punctuation_oddities(products):
    found = set()
    for p in products:
        for field in ('name', 'registrant'):
            for label, test in ODD_PUNCTUATION:
                if test(p[field]):
                    found.add((label, p[field]))
    return [{'issue': i, 'text': t} for i, t in sorted(found)]


def correction_status(products, aliases, corrections):
    """Products each reviewed correction changes, recomputed from the EPA spellings, and
    the number of products with any corrected name."""
    raw = [
        {
            'name_raw': p.get('name_raw', p['name']),
            'registrant_raw': p.get('registrant_raw', p['registrant']),
        }
        for p in products
    ]
    shown, hits = display_names(raw, aliases, corrections)
    uncorrected, _ = display_names(raw, aliases, {'corrections': []})
    rules = correction_rules(corrections)
    entries = [
        {'field': e['field'], 'match': e['match'], 'replace': e['replace'], 'products': hits[i]}
        for i, (e, _) in enumerate(rules)
    ]
    return entries, sum(a != b for a, b in zip(shown, uncorrected, strict=True))


def near_limit(a, b):
    """v1's threshold: 2 edits for short names, 3 up to 20 characters, then 4."""
    longer = max(len(a), len(b))
    return 2 if longer <= 10 else 3 if longer <= 20 else 4


def company_number(registration):
    """EPA company number: the distributor's for a DP record (third part), else the first."""
    parts = registration.split('-')
    return parts[2] if len(parts) == 3 else parts[0]


def core_key(name):
    """The loose key without legal-form words and any d/b/a trade name."""
    key = re.split(r'\bd ?b ?a\b', loose_key(name))[0]
    return ' '.join(w for w in key.split() if w not in LEGAL_WORDS)


def distinct_key(name):
    """The core key without generic words ("seed", "hybrids", "crop", ...)."""
    return ' '.join(w for w in core_key(name).split() if w not in GENERIC_WORDS)


def leading_word(name):
    """The first word of the core key, when it is distinctive enough to compare."""
    words = core_key(name).split()
    return words[0] if words and len(words[0]) >= 4 and words[0] not in GENERIC_WORDS else None


def company_limit(a, b):
    """Edits allowed between distinctive keys: none for short ones, then 1, 2, 3."""
    shorter = min(len(a), len(b))
    return 0 if shorter <= 5 else 1 if shorter <= 10 else 2 if shorter <= 20 else 3


def registrant_rows(products):
    """Display name -> its raw spellings, product count and EPA company numbers."""
    rows = {}
    for p in products:
        shown = p['registrant']
        row = rows.setdefault(
            shown, {'name': shown, 'raw': collections.Counter(), 'products': 0, 'companies': set()}
        )
        row['raw'][p.get('registrant_raw', shown)] += 1
        row['products'] += 1
        row['companies'].add(company_number(p['id']))
    return rows


def describe(row):
    return {
        'name': row['name'],
        'products': row['products'],
        'company_numbers': sorted(row['companies'], key=int),
    }


def kept_apart(row_a, row_b, kept_separate):
    """Whether a reviewed `kept_separate` entry covers both registrants' company numbers."""
    both = row_a['companies'] | row_b['companies']
    return any(both <= set(entry['companies']) for entry in kept_separate)


def registrant_candidates(rows, kept_separate=()):
    """Pairs of displayed registrants that may be one company, except pairs reviewed and
    kept separate (registrant-aliases.json `kept_separate`). Never merged automatically."""
    found = {}
    names = sorted(rows)
    for a, b in itertools.combinations(names, 2):
        if kept_apart(rows[a], rows[b], kept_separate):
            continue
        reasons = []
        if core_key(a) and core_key(a) == core_key(b):
            reasons.append('same name apart from legal form or d/b/a')
        da, db = distinct_key(a), distinct_key(b)
        limit = company_limit(da, db)
        distance = typo_distance(da, db, limit)
        if da and db and 0 < distance <= limit:
            reasons.append(f'{distance} edit(s) apart, ignoring generic words')
        if leading_word(a) and leading_word(a) == leading_word(b):
            reasons.append(f'same leading word "{leading_word(a)}"')
        if reasons:
            found[(a, b)] = {
                'names': [describe(rows[a]), describe(rows[b])],
                'reasons': reasons,
            }
    return list(found.values())


def loose_groups(values):
    """Groups of distinct spellings that share a loose key (v1's loose duplicates)."""
    groups = collections.defaultdict(set)
    for v in values:
        groups[loose_key(v)].add(v)
    return sorted((sorted(g) for g in groups.values() if len(g) > 1), key=lambda g: g[0])


def unused_reference(catalog, overrides=None, source_refs=None):
    """Reference entries that no published product uses: reviewed ingredients
    (ingredients.json, published as `ingredient_reference`), ingredient type overrides
    (ingredient-types.json), label extracts (label-specs.json) and saved Greenbook/CDMS
    links (source-references.json) for registrations not in the catalog."""
    overrides = load_ingredient_type_overrides() if overrides is None else overrides
    source_refs = load_source_references() if source_refs is None else source_refs
    products = catalog['products']
    names = {norm(a['name']) for p in products for a in p['ingredients']}
    ids = {p['id'] for p in products}
    reference = catalog.get('ingredient_reference') or {}
    specs = (catalog.get('label_specs') or {}).get('records', [])
    return {
        'ingredients': sorted(reference[k]['name'] for k in reference if k not in names),
        'ingredient_type_overrides': sorted(
            overrides[k]['name'] for k in overrides if k not in names
        ),
        'label_specs': sorted(
            r['registration_number'] for r in specs if r['registration_number'] not in ids
        ),
        'source_references': sorted(set(source_refs) - ids),
    }


def type_disagreements(products, overrides=None):
    """Ingredients whose name rule (ingredient_types.py) gives another type than EPA gives
    the products with only that ingredient. Reviewed overrides are settled."""
    overrides = load_ingredient_type_overrides() if overrides is None else overrides
    epa = epa_ingredient_types(products)
    names = {norm(a['name']): a['name'] for p in products for a in p['ingredients']}
    return [
        {'name': names[key], 'rule': classify(names[key], {})[0], 'epa': epa[key]}
        for key in sorted(epa)
        if key not in overrides and classify(names[key], {})[0] != epa[key]
    ]


def unknown_epa_types(products):
    """EPA pesticide types ingredient_types.EPA_TYPE doesn't know, with product counts."""
    kinds = collections.Counter(p.get('pesticide_type') for p in products)
    return sorted((k, n) for k, n in kinds.items() if k and k not in EPA_TYPE)


def audit(catalog, aliases=None, corrections=None, overrides=None, source_refs=None):
    aliases = ALIASES if aliases is None else aliases
    corrections = CORRECTIONS if corrections is None else corrections
    not_typos = set(corrections.get('not_typos', ()))
    products = catalog['products']
    applied, corrected = correction_status(products, aliases, corrections)
    rows = registrant_rows(products)
    raw_names = {p.get('registrant_raw', p['registrant']) for p in products}
    raw_keys = {loose_key(n) for n in raw_names}
    index = alias_index(aliases)

    alias_issues = []
    for entry in aliases['registrants']:
        missing = [m for m in entry['match'] if loose_key(m) not in raw_keys]
        if len(missing) == len(entry['match']):
            alias_issues.append(f'never hit: "{entry["display"]}" (no spelling is in the data)')
        elif missing:
            alias_issues.append(
                f'partly hit: "{entry["display"]}" (absent: '
                + ', '.join(f'"{m}"' for m in missing)
                + ')'
            )

    shown_companies = {c for row in rows.values() for c in row['companies']}
    for entry in aliases.get('kept_separate', []):
        missing = [c for c in entry['companies'] if c not in shown_companies]
        if missing:
            alias_issues.append(
                'kept_separate entry partly stale (no products from EPA co. '
                + ', '.join(missing)
                + '): '
                + entry['reason']
            )

    # Spellings shown under one name by the loose key alone (not yet reviewed).
    unpinned = [
        {
            **describe(row),
            'raw': [f'{raw} ({n})' for raw, n in sorted(row['raw'].items())],
        }
        for row in sorted(rows.values(), key=lambda r: r['name'])
        if len(row['raw']) > 1 and not any(loose_key(r) in index for r in row['raw'])
    ]

    product_raw = [p.get('name_raw', p['name']) for p in products]
    shown_by_key = collections.defaultdict(set)
    for p in products:
        shown_by_key[loose_key(p['name'])].add(p['name'])
    compact = collections.defaultdict(set)
    for p in products:
        compact[loose_key(p['name']).replace(' ', '')].add(p['name'])

    ingredient_names = sorted({a['name'] for p in products for a in p['ingredients']})
    by_code = collections.defaultdict(set)
    for p in products:
        for a in p['ingredients']:
            by_code[a.get('pc_code')].add(a['name'])
    reference = catalog.get('ingredient_reference') or {}
    unmatched = [n for n in ingredient_names if norm(n) not in reference]
    ingredient_near = []
    for name in unmatched:
        for key in reference:
            limit = near_limit(norm(name), key)
            distance = typo_distance(norm(name), key, limit)
            if 0 < distance <= limit:
                ingredient_near.append(
                    {'name': name, 'reference': reference[key]['name'], 'distance': distance}
                )

    return {
        'registrants': {'raw': len(raw_names), 'shown': len(rows)},
        'alias_issues': alias_issues,
        'unpinned_registrant_groups': unpinned,
        'registrant_candidates': registrant_candidates(rows, aliases.get('kept_separate', [])),
        'product_loose_duplicates': sorted(
            (sorted(v) for v in shown_by_key.values() if len(v) > 1), key=lambda g: g[0]
        ),
        'product_spacing_variants': sorted(
            (
                sorted(v)
                for v in compact.values()
                if len(v) > 1 and len({loose_key(x) for x in v}) > 1
            ),
            key=lambda g: g[0],
        ),
        'product_raw_spacing': sum(
            n != n.strip() or '  ' in n or bool(re.search(r'[\x00-\x1f\x7f-\x9f]', n))
            for n in product_raw
        ),
        'ingredient_loose_duplicates': loose_groups(ingredient_names),
        'ingredient_spellings_per_pc_code': {
            code: sorted(names) for code, names in sorted(by_code.items()) if len(names) > 1
        },
        'ingredients_without_reference': len(unmatched),
        'ingredient_near_misses': sorted(ingredient_near, key=lambda x: (x['distance'], x['name'])),
        'type_disagreements': type_disagreements(products, overrides),
        'unknown_epa_types': unknown_epa_types(products),
        'unused_reference': unused_reference(catalog, overrides, source_refs),
        'corrections': {
            'entries': len(applied),
            'products': corrected,
            'stale': [c for c in applied if not c['products']],
        },
        'typo_candidates': typo_candidates(products, not_typos),
        'registrant_mismatches': registrant_mismatches(products, not_typos),
        'punctuation_oddities': punctuation_oddities(products),
    }


def _company(d):
    n = d['products']
    products = f'{n} product' + ('' if n == 1 else 's')
    return f'"{d["name"]}" ({products}; EPA co. {", ".join(d["company_numbers"])})'


def report(result):
    out = []
    r = result['registrants']
    out.append(f'Name audit: {r["raw"]} EPA registrant spellings shown as {r["shown"]} names.')

    def section(title, items, render):
        out.append('')
        out.append(f'{title}: {len(items)}' if items else f'{title}: none')
        out.extend('  ' + render(x) for x in items)

    section('Alias file issues', result['alias_issues'], str)
    section(
        'Registrant spellings joined by the loose key only (pin them in registrant-aliases.json)',
        result['unpinned_registrant_groups'],
        lambda g: g['name'] + '  <-  ' + '  |  '.join(g['raw']),
    )
    section(
        'Registrants that may be one company (review; never merged automatically)',
        result['registrant_candidates'],
        lambda c: (
            '  vs  '.join(_company(d) for d in c['names']) + '  [' + '; '.join(c['reasons']) + ']'
        ),
    )
    section(
        'Product names differing only in punctuation or case',
        result['product_loose_duplicates'],
        lambda g: '  vs  '.join(f'"{n}"' for n in g),
    )
    section(
        'Product names differing only in spacing',
        result['product_spacing_variants'],
        lambda g: '  vs  '.join(f'"{n}"' for n in g),
    )
    out.append('')
    out.append(
        f'EPA product names with stray spaces or control characters (cleaned for display): '
        f'{result["product_raw_spacing"]}'
    )
    section(
        'Ingredient names differing only in punctuation or case',
        result['ingredient_loose_duplicates'],
        lambda g: '  vs  '.join(f'"{n}"' for n in g),
    )
    section(
        'PC codes with more than one ingredient spelling',
        list(result['ingredient_spellings_per_pc_code'].items()),
        lambda kv: kv[0] + ': ' + '  vs  '.join(f'"{n}"' for n in kv[1]),
    )
    out.append('')
    out.append(
        f'Ingredient names without a FRAC/IRAC reference entry: '
        f'{result["ingredients_without_reference"]} (mostly biologicals and traits, by design)'
    )
    section(
        'Ingredient near-misses against the reference (check for a spelling variant)',
        result['ingredient_near_misses'],
        lambda x: f'[{x["distance"]}] "{x["name"]}"  ->  reference "{x["reference"]}"',
    )
    section(
        "Ingredient types where the name rules and EPA's own type disagree (add a genus or"
        ' term to ingredient_types.py, or an override to ingredient-types.json)',
        result['type_disagreements'],
        lambda x: f'"{x["name"]}": rules say {x["rule"]}, EPA says {x["epa"]}',
    )
    section(
        'EPA pesticide types ingredient_types.py does not know (add to EPA_TYPE)',
        result['unknown_epa_types'],
        lambda x: f'"{x[0]}" ({x[1]} products)',
    )
    unused = result['unused_reference']
    section(
        'Reviewed ingredients (ingredients.json) no product lists (remove, or a spelling to check)',
        unused['ingredients'],
        str,
    )
    section(
        'Ingredient type overrides (ingredient-types.json) no product lists',
        unused['ingredient_type_overrides'],
        str,
    )
    section(
        'Label extracts (label-specs.json) for registrations not in the catalog',
        unused['label_specs'],
        str,
    )
    section(
        'Saved Greenbook/CDMS links (source-references.json) for registrations not in the catalog',
        unused['source_references'],
        str,
    )
    c = result['corrections']
    out.append('')
    out.append(
        f'Typo corrections (reference/name-corrections.json): {c["entries"]} entries, '
        f'{c["products"]} products shown with a corrected name or registrant'
    )
    section(
        'Correction entries that match nothing (stale: EPA fixed it, or the name is gone)',
        c['stale'],
        lambda x: f'{x["field"]}: "{x["match"]}" -> "{x["replace"]}"',
    )
    section(
        'Possible typos: rare words close to common ones (fix, or list in not_typos)',
        result['typo_candidates'],
        lambda x: (
            f'"{x["word"]}" ({x["uses"]}) like "{", ".join(x["like"])}": '
            + '  |  '.join(x['examples'])
        ),
    )
    section(
        "Product names that misspell their registrant's name",
        result['registrant_mismatches'],
        lambda x: f'"{x["name"]}"  by  "{x["registrant"]}"',
    )
    section(
        'Odd punctuation in names',
        result['punctuation_oddities'],
        lambda x: f'{x["issue"]}: "{x["text"]}"',
    )
    return '\n'.join(out)


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument('--catalog', default=str(ROOT.parent / 'public/data/catalog.json'))
    args = parser.parse_args()
    catalog = json.loads(pathlib.Path(args.catalog).read_text(encoding='utf-8'))
    print(report(audit(catalog)))
    import_audit = pathlib.Path(args.catalog).with_name('epa-import-audit.json')
    if import_audit.exists():
        print()
        print(storage_report(json.loads(import_audit.read_text(encoding='utf-8'))))
    return 0


def storage_report(import_audit):
    """The stored-grain review (scope.json) from the import audit: products listing a
    grain or seed storage site that neither reviewed list covers, and stale entries."""
    out = []
    items = import_audit.get('unreviewed_storage_products', [])
    title = (
        'Products with a grain or seed storage site, not reviewed (add to scope.json'
        ' excluded_registrations if a stored-grain product, else kept_storage_products)'
    )
    out.append(f'{title}: {len(items)}' if items else f'{title}: none')
    out.extend(
        f'  {x["registration_number"]} "{x["name"]}": ' + '; '.join(x['storage_sites'])
        for x in items
    )
    stale = import_audit.get('stale_storage_entries', [])
    title = 'scope.json stored-grain entries with no active EPA row (remove)'
    out.append(f'{title}: ' + (', '.join(stale) if stale else 'none'))
    return '\n'.join(out)


if __name__ == '__main__':
    sys.exit(main())
