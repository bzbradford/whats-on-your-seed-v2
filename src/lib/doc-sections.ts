// The reading tabs (Treatment guide, Sources & updates): their sections, in order, for
// the in-page table of contents, the `#guide-…` / `#sources-…` links to each section,
// and which section the reader is in.

export interface DocSection {
  id: string;
  title: string;
}

export const GUIDE_SECTIONS: readonly DocSection[] = [
  { id: 'guide-types', title: 'Treatment types' },
  { id: 'guide-frac', title: 'FRAC & IRAC groups' },
  { id: 'guide-signals', title: 'Signal words & warnings' },
  { id: 'guide-bmps', title: 'Best management practices' },
  { id: 'guide-terms', title: 'Abbreviations & terms' },
  { id: 'guide-references', title: 'References & review dates' },
];

export const SOURCES_SECTIONS: readonly DocSection[] = [
  { id: 'sources-summary', title: 'At a glance' },
  { id: 'sources-about', title: 'About this tool' },
  { id: 'sources-currency', title: 'Data currency & history' },
  { id: 'sources-coverage', title: 'Coverage of the EPA export' },
  { id: 'sources-sites', title: 'Products by EPA site' },
  { id: 'sources-signals', title: 'Signal words & classification' },
  { id: 'sources-connections', title: 'Source dates & connections' },
  { id: 'sources-scope', title: 'Scope & ingredient quality' },
  { id: 'sources-updates', title: 'Automatic EPA updates' },
  { id: 'sources-products', title: 'Products & technologies' },
  { id: 'sources-cite', title: 'How to cite this tool' },
];

/** The section a URL fragment names (`#guide-frac`), if it is one of `sections`. */
export function sectionFromHash(hash: string, sections: readonly DocSection[]): string | null {
  let id = hash.replace(/^#/, '');
  try {
    id = decodeURIComponent(id);
  } catch {
    // keep the raw fragment
  }
  return sections.some((s) => s.id === id) ? id : null;
}

/**
 * The section being read: the last one whose top has reached `line` (the reading line
 * just below the sticky header), else the first. At the end of the page (`atEnd`) the
 * last section counts, even if its top never reaches the line.
 */
export function activeSection(
  tops: readonly { id: string; top: number }[],
  line: number,
  atEnd = false,
): string | null {
  if (!tops.length) return null;
  if (atEnd) return tops[tops.length - 1].id;
  let current = tops[0].id;
  for (const t of tops) if (t.top <= line) current = t.id;
  return current;
}
