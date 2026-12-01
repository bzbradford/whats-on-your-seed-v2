// Short display names for EPA ingredient names. EPA names plant-incorporated
// protectants by the whole construct ("Bacillus thuringiensis Cry1Ab protein and the
// genetic material (PV-ZMBK07) necessary for its production in corn event
// MON-00810-6; % dry weight"); cards, List rows and the Ingredient guide show
// "Bt Cry1Ab (PV-ZMBK07)". The full EPA name stays the identity: it is what the
// dialogs, CSV exports and searches use. Framework-free.

/** A trait protein or RNA produced in the plant (same rule as pipeline/ingredient_types.py). */
const TRAIT =
  /genetic material|\b(?:ds)?RNA\b|delta[\s-]?endotoxin|\b(?:[em]|mo)?Cry\s?\d|\bCryI|\bVip\d|\bVpb\d|\bMpp\d|\bIPD\d/i;

/** Protein names: Cry1Ab, Cry1A.105, eCry3.1Ab, mCry3A, moCry 1F, Cry1A(c), Vip3Aa20 … */
const PROTEIN =
  /\b((?:[em]|mo)?Cry\s?\d+(?:\.\d+)?[A-Za-z]{0,2}\d*(?:\.\d+)?(?:-\d)?(?:\([a-z]\))?|CryI[A-Z]\([a-z]\)|Vip\d+[A-Za-z]{0,2}\d*|Vpb\d+[A-Za-z]{0,2}\d*|Mpp\d+[A-Za-z]{0,2}\d*(?:\.\d+)?|IPD\d+[A-Za-z]{0,2}\d*)/g;

/** The DNA construct: PV-ZMBK07, PHI8999, PHP27118, pSYN12274, pTEM 12, GHBK11, ZMIR39 … */
const CONSTRUCT =
  /\b(PV\s*-\s*[A-Z]+\d+|PH[IP]\d+|p[A-Z][A-Za-z]*\s?\d+|[A-Z]{4,}\d+)\b(?:\s+or\s+(p[A-Z][A-Za-z]*\d+))?/;

/** A transformation event, when no construct is named. */
const EVENT = /\b(MON[\s-]?\d{5}|MIR\d{3}|DAS-\d{5}-\d|DP-\d{6}-\d)\b/;

const CROP = /\b(corn|maize|soy\s?bean|cotton)\b/i;

/** "Cry1A(c)" → "Cry1Ac", "CryIA(b)" → "Cry1Ab", "moCry 1F" → "moCry1F". */
function normalizeProtein(p: string): string {
  return p
    .replace(/\s+/g, '')
    .replace(/^CryI([A-Z])\(([a-z])\)$/, 'Cry1$1$2')
    .replace(/\(([a-z])\)$/, '$1');
}

/** The trait proteins (or RNA) a plant-incorporated protectant name produces, in order. */
export function traitProteins(name: string): string[] {
  const text = name.replace(/^Modified Cry/i, 'mCry');
  const rna = /\bDvSnf7(?:\.\d+)?/.exec(text);
  if (rna) return [`${rna[0]} ${/\bdsRNA\b/.test(text) ? 'dsRNA' : 'RNA'}`];
  return [...new Set([...text.matchAll(PROTEIN)].map((m) => normalizeProtein(m[1])))];
}

/** The construct, event or crop that tells a trait name from others with the same protein. */
function traitSource(name: string): string {
  const construct = CONSTRUCT.exec(name);
  if (construct) {
    const first = construct[1].replace(/\s+/g, '');
    return construct[2] ? `${first}/${construct[2]}` : first;
  }
  const event = EVENT.exec(name);
  if (event) return event[1].replace(/^MON[\s-]?/, 'MON ');
  const crop = CROP.exec(name);
  return crop ? crop[1].toLowerCase().replace(/soy\s?bean/, 'soybean') : '';
}

/** Whether an ingredient name is a plant-incorporated protectant (trait protein or RNA). */
export function isTraitName(name: string): boolean {
  return TRAIT.test(name) && traitProteins(name).length > 0;
}

/** Parentheticals and tails EPA adds that a short name can leave out. */
const DROPPED = [
  /\s*\((?:antecedent [^)]*|CA Index Name|NO INERT USE|[^)]*\bnematode)\)/gi,
  /\s+cells and spent fermentation media$/i,
  /\s*[;,]\s*%\s*(?:dry weight|dw)$/i,
];

/**
 * A readable short name: "Bt Cry1Ab (PV-ZMBK07)", "Bt Cry34Ab1/Cry35Ab1 (corn)",
 * "DvSnf7 dsRNA (MON 87411)", "Bacillus amyloliquefaciens MBI 600". Names that are
 * already short come back unchanged (spacing tidied).
 */
export function shortIngredientName(name: string): string {
  const plain = name.replace(/\s+/g, ' ').trim();
  if (isTraitName(plain)) {
    const proteins = traitProteins(plain).join('/');
    const bt = /Bacillus\s+thuringiensis/i.test(plain) || /^Modified Cry/i.test(plain);
    const source = traitSource(plain);
    return `${bt ? 'Bt ' : ''}${proteins}${source ? ` (${source})` : ''}`;
  }
  let short = plain;
  for (const pattern of DROPPED) short = short.replace(pattern, '');
  return (
    short
      .replace(/\s+-\s+/g, ' ')
      .replace(/,\s+strain\b/i, ' strain')
      .replace(/\bStrain\b/, 'strain')
      .replace(/\bsp strain\b/, 'sp. strain')
      .replace(/^Heat-Killed\b/, 'Heat-killed')
      .replace(/,\s+ext\.$/i, ' extract')
      // A binomial's species epithet is lower case ("Bacillus Licheniformis strain …").
      .replace(
        /^((?:Heat-killed )?[A-Z][a-z]+) ([A-Z])([a-z]+)\b(?= strain| extract| var\.| subsp\.)/,
        (_m, genus: string, first: string, rest: string) =>
          `${genus} ${first.toLowerCase()}${rest}`,
      )
      .trim()
  );
}
