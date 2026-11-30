"""Display cleaning for EPA name fields (registrants and product names).

EPA's APPRIL export title-cases every word ("Basf Agricultural Solutions Us, Llc",
"Beck'S") and spells some registrants several ways across its company numbers
("Albaugh, Llc" / "Albaugh, Llc."). The cleaned names are for display, filters and
sorting only: each product keeps the EPA value as `registrant_raw` / `name_raw`.

- `company_display()` / `product_display()`: deterministic spacing and casing,
  from the lists in reference/name-casing.json. Words are never added or removed.
- `loose_key()`: case- and punctuation-insensitive grouping key (v1's `looseNorm`).
  Registrants whose raw names share a key are shown under one display name.
- reference/registrant-aliases.json: hand-reviewed groups and their display name.
  Anything that is not punctuation/casing only (different words, different legal
  entities) is never merged automatically; name_audit.py lists it for review.
- reference/name-corrections.json: hand-reviewed typo fixes ("Monsnato's" ->
  "Monsanto's"), applied to the display names after the casing cleanup. Entries that
  match nothing are harmless (name_audit.py reports them as stale).
"""

import collections
import json
import re

from catalog import ROOT

CASING = json.loads((ROOT / 'reference/name-casing.json').read_text(encoding='utf-8'))
ALIASES = json.loads((ROOT / 'reference/registrant-aliases.json').read_text(encoding='utf-8'))
CORRECTIONS = json.loads((ROOT / 'reference/name-corrections.json').read_text(encoding='utf-8'))
CORRECTION_FIELDS = ('name', 'registrant')
NOT_SUPPLIED = 'Not supplied'

_WORDS = {w.casefold(): w for w in CASING['words']}
_WORDS.update({a.casefold(): a for a in CASING['acronyms']})
_SUFFIXES = CASING['legal_suffixes']
_MINOR = set(CASING['minor_words'])
_CODES = {c.casefold(): c for c in CASING['formulation_codes']}
_NUMBER_CODES = {c.casefold() for c in CASING['formulation_suffixes_after_number']}
_WORD = re.compile(r'(?<![A-Za-z0-9])([A-Za-z]+)(?![A-Za-z0-9])(\.?)')


def clean_space(value):
    """Drop control characters (EPA has a few stray C1 bytes), collapse whitespace,
    and space a comma glued to the next word ("Hybrids,Inc.")."""
    s = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]', '', str(value or ''))
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'\s+,', ',', s)
    return re.sub(r',(?=[A-Z][a-z])', ', ', s)


def _recase(s, company):
    s = re.sub(r"(?<=[A-Za-z])'S\b", "'s", s)  # Beck'S -> Beck's
    s = re.sub(r'\bd/b/a\b', 'd/b/a', s, flags=re.I)
    s = re.sub(r'\b[A-Za-z0-9-]+\.(?:com|net|org)\b', lambda m: m.group(0).lower(), s, flags=re.I)

    def word(m):
        w, dot = m.group(1), m.group(2)
        key = w.casefold()
        start = m.start()
        before = s[:start].rstrip()
        after = s[m.end() :].lstrip()
        if company and key in _SUFFIXES:
            # "Llc." -> "LLC", "Inc" -> "Inc.": the suffix decides its own period.
            return _SUFFIXES[key]
        if key in _WORDS:
            return _WORDS[key] + dot
        if not company and key in _CODES:
            return _CODES[key] + dot
        if key == 'llc':
            return 'LLC' + dot
        # Lower-case minor words mid-phrase: not first, last, or after punctuation.
        if key in _MINOR and before and before[-1].isalnum() and after and w[0].isupper():
            return key + dot
        return w + dot

    s = _WORD.sub(word, s)
    if not company:
        s = re.sub(
            r'(?<![A-Za-z0-9.])(\d+(?:\.\d+)?)([A-Za-z]{1,3})(?![A-Za-z0-9])',
            lambda m: (
                m.group(1) + m.group(2).upper()
                if m.group(2).casefold() in _NUMBER_CODES
                else m.group(0)
            ),
            s,
        )
    return s


def company_display(raw):
    """Display form of an EPA COMPANY_NAME. Casing and spacing only."""
    s = clean_space(raw)
    return _recase(s, company=True) if s else NOT_SUPPLIED


def product_display(raw):
    """Display form of an EPA PRODUCT_NAME: possessives, acronyms, formulation codes."""
    return _recase(clean_space(raw), company=False)


def loose_key(name):
    """Case-, spacing- and punctuation-insensitive key, as v1's looseNorm."""
    s = clean_space(name).casefold().replace('&', ' and ')
    s = re.sub(r"[.'’]", '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def alias_index(aliases=None):
    """Loose key of each reviewed raw spelling -> its alias entry. Rejects ambiguity."""
    aliases = ALIASES if aliases is None else aliases
    index = {}
    for entry in aliases['registrants']:
        if not entry.get('display') or not entry.get('reason') or not entry.get('match'):
            raise ValueError('Registrant alias entries need match, display and reason')
        for raw in entry['match']:
            key = loose_key(raw)
            if key in index and index[key] is not entry:
                raise ValueError('Registrant alias spelling listed twice: ' + raw)
            index[key] = entry
    return index


def registrant_groups(raw_names, aliases=None):
    """Map each raw registrant name to its display name.

    Raw names are grouped by loose key; reviewed alias entries join groups and fix
    the display name. An unreviewed group with several display spellings uses the
    one with the most products (then the alphabetically first), so it is stable for
    a given catalog; name_audit.py lists those groups so they can be pinned.
    """
    index = alias_index(aliases)
    counts = collections.Counter(raw_names)
    groups = collections.defaultdict(collections.Counter)
    for raw, n in counts.items():
        key = loose_key(raw)
        entry = index.get(key)
        group = ('alias', entry['display']) if entry else ('key', key)
        groups[group][company_display(raw)] += n
    result = {}
    for raw in counts:
        key = loose_key(raw)
        entry = index.get(key)
        if entry:
            result[raw] = entry['display']
            continue
        spellings = groups[('key', key)]
        result[raw] = min(spellings, key=lambda s: (-spellings[s], s))
    return result


def correction_rules(corrections=None):
    """Validated (entry, compiled pattern) pairs from reference/name-corrections.json.

    `match` is the display text (after casing cleanup), matched case-sensitively as
    whole words; with `whole`, it must be the entire display value.
    """
    corrections = CORRECTIONS if corrections is None else corrections
    rules, seen = [], set()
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
        if entry.get('whole'):
            pattern = re.compile('^' + re.escape(match) + '$')
        else:
            pattern = re.compile(r'(?<![A-Za-z0-9])' + re.escape(match) + r'(?![A-Za-z0-9])')
        rules.append((entry, pattern))
    return rules


def correct(text, field, rules, hits=None):
    """Apply the corrections for `field` in file order; count matches per rule in `hits`."""
    for i, (entry, pattern) in enumerate(rules):
        if entry['field'] != field:
            continue
        text, n = pattern.subn(lambda m, r=entry['replace']: r, text)
        if n and hits is not None:
            hits[i] += 1
    return text


def display_names(products, aliases=None, corrections=None):
    """(name, registrant) display pairs for each product, from its EPA values, and the
    number of products each correction rule changed (a Counter by rule index)."""
    rules = correction_rules(corrections)
    names = registrant_groups([p['registrant_raw'] for p in products], aliases)
    hits = collections.Counter()
    shown = [
        (
            correct(product_display(p['name_raw']), 'name', rules, hits),
            correct(names[p['registrant_raw']], 'registrant', rules, hits),
        )
        for p in products
    ]
    return shown, hits


def clean_products(products, aliases=None, corrections=None):
    """Set display names in place; the EPA values stay in registrant_raw / name_raw."""
    shown, _ = display_names(products, aliases, corrections)
    for p, (name, registrant) in zip(products, shown, strict=True):
        p['name'] = name
        p['registrant'] = registrant
    return products
