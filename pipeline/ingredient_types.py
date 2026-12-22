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
- Conventional chemical: everything else (synthetic or inorganic chemicals), unless EPA
  types every product with only that ingredient as something else.

Standard library only.
"""

import re

from reference import load_ingredient_type_overrides, norm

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


OVERRIDES = load_ingredient_type_overrides()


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


# EPA product type -> ingredient type. EPA's Antimicrobial seed disinfectants count as
# conventional chemicals here (docs/decisions.md).
EPA_TYPE = {
    'Plant-Incorp. Protectant': 'Plant-incorporated protectant',
    'Conventional Chemical': 'Conventional chemical',
    'Antimicrobial': 'Conventional chemical',
    'Microbial': 'Microbial',
    'Biochemical': 'Biochemical',
}


def epa_ingredient_types(products):
    """Normalised ingredient name -> its type according to EPA: that of the Section 3
    products with it as their only ingredient, where they agree. A blank or unknown EPA
    type says nothing (name_audit.py lists unknown ones)."""
    found = {}
    for p in products:
        kind = EPA_TYPE.get(p.get('pesticide_type'))
        if kind and p.get('record_type') == 'Sec3' and len(p['ingredients']) == 1:
            found.setdefault(norm(p['ingredients'][0]['name']), set()).add(kind)
    return {name: next(iter(kinds)) for name, kinds in found.items() if len(kinds) == 1}


FROM_EPA = 'Rule: no name rule matched; EPA types its single-ingredient products this way'


def ingredient_types(products, overrides=None):
    """The published map: normalised name -> {type, basis}, sorted by key. A name no rule
    knows (a new genus, say) takes EPA's type before the conventional default."""
    names = {norm(a['name']): a['name'] for p in products for a in p['ingredients']}
    epa = epa_ingredient_types(products)

    def typed(key, name):
        found = classify(name, overrides)
        if found == DEFAULT and epa.get(key, DEFAULT[0]) != DEFAULT[0]:
            return epa[key], FROM_EPA
        return found

    return {
        key: dict(zip(('type', 'basis'), typed(key, name), strict=True))
        for key, name in sorted(names.items())
    }
