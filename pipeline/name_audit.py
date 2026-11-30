"""Report possible name duplicates in a published catalog, for manual review.

A port of v1's fuzzy analysis (scripts/build-data.js): alias audit, loose
duplicates and edit-distance near-misses, extended to registrants and product
names. It only reports: nothing here changes the catalog, and findings never
fail a job. Decide each candidate by hand; record reviewed registrant merges in
reference/registrant-aliases.json and casing fixes in reference/name-casing.json.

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

from catalog import ROOT, norm
from names import ALIASES, alias_index, loose_key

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


def edit_distance(a, b, limit=None):
    """Levenshtein distance; with `limit`, any value above it is returned as limit + 1."""
    if a == b:
        return 0
    if limit is not None and abs(len(a) - len(b)) > limit:
        return limit + 1
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        current = [i]
        for j, cb in enumerate(b, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (ca != cb)))
        if limit is not None and min(current) > limit:
            return limit + 1
        previous = current
    return previous[-1]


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


def registrant_candidates(rows):
    """Pairs of displayed registrants that may be one company. Never merged automatically."""
    found = {}
    names = sorted(rows)
    for a, b in itertools.combinations(names, 2):
        reasons = []
        if core_key(a) and core_key(a) == core_key(b):
            reasons.append('same name apart from legal form or d/b/a')
        da, db = distinct_key(a), distinct_key(b)
        limit = company_limit(da, db)
        distance = edit_distance(da, db, limit)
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


def audit(catalog, aliases=None):
    aliases = ALIASES if aliases is None else aliases
    products = catalog['products']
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
            distance = edit_distance(norm(name), key, limit)
            if 0 < distance <= limit:
                ingredient_near.append(
                    {'name': name, 'reference': reference[key]['name'], 'distance': distance}
                )

    return {
        'registrants': {'raw': len(raw_names), 'shown': len(rows)},
        'alias_issues': alias_issues,
        'unpinned_registrant_groups': unpinned,
        'registrant_candidates': registrant_candidates(rows),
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
    return '\n'.join(out)


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument('--catalog', default=str(ROOT.parent / 'public/data/catalog.json'))
    args = parser.parse_args()
    catalog = json.loads(pathlib.Path(args.catalog).read_text(encoding='utf-8'))
    print(report(audit(catalog)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
