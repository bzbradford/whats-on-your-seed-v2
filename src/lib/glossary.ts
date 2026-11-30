// The Treatment guide's "Abbreviations & terms" (brought forward from the master-era UI,
// legacy #seed-abbreviations), as data, and the filter behind its search box. The wording
// is the legacy text; keep it when editing.

export interface GlossaryTerm {
  /** As shown ("AI / a.i."). */
  term: string;
  /** The full name, shown in bold. */
  name: string;
  /** The plain-language explanation that follows the name. */
  text: string;
}

export interface GlossaryReference {
  url: string;
  text: string;
}

export interface GlossaryGroup {
  id: string;
  title: string;
  terms: GlossaryTerm[];
  /** Text before the group's references (optional). */
  note?: string;
  references: GlossaryReference[];
}

export const GLOSSARY: readonly GlossaryGroup[] = [
  {
    id: 'terms-resistance',
    title: 'Ingredients & resistance',
    terms: [
      {
        term: 'AI / a.i.',
        name: 'Active ingredient.',
        text: 'The component responsible for a pesticide’s intended pest-control effect.',
      },
      {
        term: 'DMI',
        name: 'Demethylation inhibitor.',
        text: 'A fungicide group that disrupts sterol production in fungi; FRAC group 3.',
      },
      {
        term: 'FRAC',
        name: 'Fungicide Resistance Action Committee.',
        text: 'The organization behind the fungicide resistance-group codes shown in this tool.',
      },
      {
        term: 'IRAC',
        name: 'Insecticide Resistance Action Committee.',
        text: 'The organization behind the insecticide mode-of-action codes shown in this tool.',
      },
      {
        term: 'MBC',
        name: 'Methyl benzimidazole carbamate.',
        text: 'A fungicide group that interferes with fungal cell division; FRAC group 1.',
      },
      {
        term: 'MOA / MoA',
        name: 'Mode of action.',
        text: 'How a pesticide affects a biological process in its target organism.',
      },
      {
        term: 'QoI',
        name: 'Quinone outside inhibitor.',
        text: 'A fungicide group that interrupts fungal respiration. The ingredient guide identifies the applicable FRAC code.',
      },
      {
        term: 'SDHI',
        name: 'Succinate dehydrogenase inhibitor.',
        text: 'A fungicide group that interrupts fungal respiration; FRAC group 7.',
      },
    ],
    note: 'FRAC and IRAC use separate classification systems. Their codes describe resistance groups, not ratings of safety or effectiveness.',
    references: [
      {
        url: 'https://www.frac.info/media/bfjnhtl5/frac-code-list-2026.pdf',
        text: 'FRAC code list (PDF, new tab)',
      },
      { url: 'https://irac-online.org/mode-of-action/', text: 'IRAC classification (new tab)' },
    ],
  },
  {
    id: 'terms-safety',
    title: 'Safety & handling',
    terms: [
      {
        term: 'BMP / BMPs',
        name: 'Best management practice(s).',
        text: 'Practices intended to improve handling and reduce unintended impacts.',
      },
      {
        term: 'IPM',
        name: 'Integrated pest management.',
        text: 'An approach combining pest identification, monitoring, prevention, and appropriate control methods.',
      },
      {
        term: 'PPE',
        name: 'Personal protective equipment.',
        text: 'Protective clothing and equipment; use the current label to identify what is required.',
      },
      {
        term: 'RUP',
        name: 'Restricted-use pesticide.',
        text: 'Refers to restricted-use classification. The tool displays the EPA export’s reported flag; check the current label for requirements.',
      },
      {
        term: 'SDS',
        name: 'Safety data sheet.',
        text: 'A document describing chemical hazards and protective measures. Read it alongside the pesticide label.',
      },
    ],
    references: [
      {
        url: 'https://www.epa.gov/safepestcontrol/integrated-pest-management-ipm-principles',
        text: 'EPA’s IPM principles (new tab)',
      },
      {
        url: 'https://www.epa.gov/pesticide-labels/bilingual-labeling-questions-answers',
        text: 'EPA labeling terminology (new tab)',
      },
      {
        url: 'https://www.osha.gov/Publications/OSHA3514.html',
        text: 'OSHA’s safety data sheet guide (new tab)',
      },
    ],
  },
  {
    id: 'terms-sources',
    title: 'Organizations & data sources',
    terms: [
      {
        term: 'APPRIL',
        name: 'Active Pesticide Product Registration Informational Listing.',
        text: 'The EPA database whose Excel export supplies this catalog’s product records.',
      },
      {
        term: 'CDMS',
        name: 'Crop Data Management Systems.',
        text: 'A provider of agricultural product information; saved references are identified separately from EPA records.',
      },
      {
        term: 'CPN',
        name: 'Crop Protection Network.',
        text: 'The agricultural education network associated with this tool.',
      },
      {
        term: 'DP',
        name: 'Distributor product.',
        text: 'An EPA registration-type code in the source export. Keep the full distributor registration number when identifying a product.',
      },
      {
        term: 'EPA',
        name: 'U.S. Environmental Protection Agency.',
        text: 'The federal agency that supplies the registration data used here.',
      },
      {
        term: 'PPLS',
        name: 'Pesticide Product Label System.',
        text: 'EPA’s searchable collection of pesticide product labels.',
      },
      {
        term: 'Sec3',
        name: 'Section 3 product.',
        text: 'EPA’s registration-type code for a product registered under section 3 of the Federal Insecticide, Fungicide, and Rodenticide Act.',
      },
    ],
    references: [
      {
        url: 'https://www.epa.gov/ingredients-used-pesticide-products/how-search-information-about-pesticide-ingredients-and-labels',
        text: 'EPA database names and registration codes (new tab)',
      },
    ],
  },
  {
    id: 'terms-downloads',
    title: 'Downloads & citations',
    terms: [
      {
        term: 'CSV',
        name: 'Comma-separated values.',
        text: 'A data file that can be opened in Excel or other spreadsheet software.',
      },
      {
        term: 'DOI',
        name: 'Digital object identifier.',
        text: 'A persistent identifier used to find and cite a publication, when one has been assigned.',
      },
      {
        term: 'PDF',
        name: 'Portable Document Format.',
        text: 'A document format used for product labels and printable references.',
      },
    ],
    references: [],
  },
];

/** Every term, for counts. */
export const GLOSSARY_SIZE = GLOSSARY.reduce((n, g) => n + g.terms.length, 0);

/** Lowercase with punctuation and spacing folded, so "ai", "a.i." and "A I" all match. */
function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * The groups with only the terms that match `query`: every query word starts a word of
 * the term, its name or its explanation ("rup" finds RUP, not "disrupts"). Groups left
 * empty are dropped; a blank query keeps everything.
 */
export function filterGlossary(groups: readonly GlossaryGroup[], query: string): GlossaryGroup[] {
  const words = fold(query).split(' ').filter(Boolean);
  if (!words.length) return [...groups];
  const compact = fold(query).replace(/ /g, '');
  return groups
    .map((g) => ({
      ...g,
      terms: g.terms.filter((t) => {
        const hay = ' ' + fold(`${t.term} ${t.name} ${t.text}`);
        // "a.i." folds to "a i": also try the query without spaces against the term.
        return (
          words.every((w) => hay.includes(' ' + w)) ||
          (compact.length > 1 && fold(t.term).replace(/ /g, '').includes(compact))
        );
      }),
    }))
    .filter((g) => g.terms.length);
}

/** The text before item `i` of `n` in "a and b" / "a, b, and c" (the reference lists). */
export function listSeparator(i: number, n: number): string {
  if (i === 0) return '';
  if (n === 2) return ' and ';
  return i === n - 1 ? ', and ' : ', ';
}
