"""Ingredient type: what kind of active ingredient a name is, independent of the
products listing it (EPA types products, and a combination product's type says
nothing about each of its ingredients).

Four types, by rules on the EPA ingredient name, then hand-reviewed overrides with
reasons (reference/ingredient-types.json):

- Plant-incorporated protectant: a trait protein or RNA produced in the plant
  ("Bacillus thuringiensis Cry1F protein and the genetic material necessary for its
  production ... in corn", "DvSnf7 ... RNA").
- Microbial: a microorganism, named by genus (and usually strain).
- Biochemical: naturally occurring substances with a non-toxic mode of action that
  EPA reviews as biochemical pesticides (plant hormones and signals, extracts,
  chitosan, harpin, phosphites ...).
- Conventional chemical: everything else (synthetic or inorganic chemicals).

Standard library only.
"""

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent
TYPES = ('Conventional chemical', 'Biochemical', 'Microbial', 'Plant-incorporated protectant')

PIP = re.compile(
    r'genetic material|\b(?:ds)?RNA\b|delta[\s-]?endotoxin'
    r'|\b(?:[em]|mo)?Cry\s?\d|\bCryI|\bVip\d|\bVpb\d|\bMpp\d|\bIPD\d',
    re.I,
)
# Genera of the microbial pesticides and inoculants seen in seed treatments.
GENERA = (
    'Azospirillum',
    'Bacillus',
    'Beauveria',
    'Bradyrhizobium',
    'Brevibacillus',
    'Burkholderia',
    'Chromobacterium',
    'Clonostachys',
    'Coniothyrium',
    'Delftia',
    'Gluconobacter',
    'Hanseniaspora',
    'Isaria',
    'Kosakonia',
    'Mesorhizobium',
    'Metarhizium',
    'Methylobacterium',
    'Methylorubrum',
    'Paenibacillus',
    'Pasteuria',
    'Penicillium',
    'Priestia',
    'Pseudomonas',
    'Purpureocillium',
    'Pythium',
    'Rhizobium',
    'Sinorhizobium',
    'Streptomyces',
    'Trichoderma',
)
MICROBIAL = re.compile(r'^(?:heat-killed\s+)?(?:' + '|'.join(GENERA) + r')\b', re.I)
BIOCHEMICAL = re.compile(
    r'gibberell|indole-3|abscisic|salicylic|kinetin|cytokinin|jasmon|brassinolide'
    r'|chitosan|chitooligosaccharide|harpin|peptide|\bextract\b|\bext\.|saponin'
    r'|polyhydroxy acids|phosphite',
    re.I,
)

RULES = (
    (PIP, 'Plant-incorporated protectant', 'Rule: a trait protein or RNA produced in the plant'),
    (MICROBIAL, 'Microbial', 'Rule: a microorganism, named by genus and strain'),
    (
        BIOCHEMICAL,
        'Biochemical',
        'Rule: a naturally occurring plant hormone, signal, extract or similar substance',
    ),
)
DEFAULT = ('Conventional chemical', 'Rule: no biological rule matched (synthetic or inorganic)')


def norm(s):
    return re.sub(r'\s+', ' ', str(s).strip()).casefold()


def load_overrides(path=ROOT / 'reference/ingredient-types.json'):
    data = json.loads(pathlib.Path(path).read_text(encoding='utf-8'))
    overrides = {}
    for item in data['overrides']:
        if item['type'] not in TYPES:
            raise ValueError('Unknown ingredient type: ' + item['type'])
        if not item.get('reason'):
            raise ValueError('Ingredient type override without a reason: ' + item['name'])
        key = norm(item['name'])
        if key in overrides:
            raise ValueError('Duplicate ingredient type override: ' + item['name'])
        overrides[key] = item
    return overrides


OVERRIDES = load_overrides()


def classify(name, overrides=None):
    """(type, basis) of an ingredient name: a reviewed override, else the first rule."""
    overrides = OVERRIDES if overrides is None else overrides
    item = overrides.get(norm(name))
    if item:
        return item['type'], 'Reviewed: ' + item['reason']
    for pattern, kind, basis in RULES:
        if pattern.search(name):
            return kind, basis
    return DEFAULT


def ingredient_types(names, overrides=None):
    """The published map: normalised name -> {type, basis}, sorted by key."""
    return {
        key: dict(zip(('type', 'basis'), classify(name, overrides), strict=True))
        for key, name in sorted({norm(n): n for n in names}.items())
    }
