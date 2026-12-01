import { describe, expect, it } from 'vitest';
import {
  GUIDE_SECTIONS,
  SOURCES_SECTIONS,
  activeSection,
  sectionFromHash,
} from '../../src/lib/doc-sections';

describe('reading-tab sections', () => {
  it('ids are unique and carry their tab prefix', () => {
    const ids = [...GUIDE_SECTIONS, ...SOURCES_SECTIONS].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(GUIDE_SECTIONS.every((s) => s.id.startsWith('guide-'))).toBe(true);
    expect(SOURCES_SECTIONS.every((s) => s.id.startsWith('sources-'))).toBe(true);
  });
});

describe('sectionFromHash', () => {
  it("names a section of the given tab, with or without '#'", () => {
    expect(sectionFromHash('#guide-frac', GUIDE_SECTIONS)).toBe('guide-frac');
    expect(sectionFromHash('sources-cite', SOURCES_SECTIONS)).toBe('sources-cite');
  });

  it("is null for another tab's section, an unknown or empty fragment", () => {
    expect(sectionFromHash('#sources-cite', GUIDE_SECTIONS)).toBeNull();
    expect(sectionFromHash('#guide-nope', GUIDE_SECTIONS)).toBeNull();
    expect(sectionFromHash('', GUIDE_SECTIONS)).toBeNull();
    expect(sectionFromHash('#', GUIDE_SECTIONS)).toBeNull();
  });

  it('decodes an escaped fragment and keeps a malformed one raw', () => {
    const sections = [
      { id: 'a b', title: 'A' },
      { id: '%E0%A4%A', title: 'Bad' },
    ];
    expect(sectionFromHash('#a%20b', sections)).toBe('a b');
    expect(sectionFromHash('#%E0%A4%A', sections)).toBe('%E0%A4%A');
  });
});

describe('activeSection', () => {
  const tops = [
    { id: 'one', top: -400 },
    { id: 'two', top: 80 },
    { id: 'three', top: 900 },
  ];

  it('is the last section whose top has reached the reading line', () => {
    expect(activeSection(tops, 100)).toBe('two');
    expect(activeSection(tops, 80)).toBe('two');
    expect(activeSection(tops, 79)).toBe('one');
  });

  it('is the first section before any top reaches the line', () => {
    const below = [
      { id: 'a', top: 500 },
      { id: 'b', top: 900 },
    ];
    expect(activeSection(below, 100)).toBe('a');
  });

  it('is the last section at the end of the page', () => {
    expect(activeSection(tops, 100, true)).toBe('three');
  });

  it('is null without sections', () => {
    expect(activeSection([], 100)).toBeNull();
    expect(activeSection([], 100, true)).toBeNull();
  });
});
