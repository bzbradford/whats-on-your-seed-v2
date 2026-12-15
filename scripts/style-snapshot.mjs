// Computed-style snapshots of the built app, for refactors that must not change the look
// (the Tailwind migration: layering the stylesheets, scoped CSS -> utilities).
//
//   node scripts/style-snapshot.mjs <base-url> <out-dir>   capture every scenario
//   node scripts/style-snapshot.mjs --diff <dir-a> <dir-b>  report what changed
//   node scripts/style-snapshot.mjs --summary <dir-a> <dir-b>  the same, grouped and
//     counted by element and property, sizes and positions left out (start here)
//   SNAP_ONLY=<regex> picks scenarios by name; SNAP_JOBS (default 4) runs them in parallel;
//   SNAP_LIMIT (default 200) caps the lines the diff prints per scenario.
// A few hover/focus captures are flaky (menus closing, the sticky state while scrolling to a
// target): rerun that scenario (SNAP_ONLY) before chasing an "only in A" line or a lone hover.
//
// Typical run (two builds of the Pages site, served side by side):
//   pnpm build --outDir /tmp/before && (checkout/edit) && pnpm build --outDir /tmp/after
//   pnpm exec vite preview --outDir /tmp/before --port 4180 &
//   pnpm exec vite preview --outDir /tmp/after --port 4181 &
//   node scripts/style-snapshot.mjs http://localhost:4180/ /tmp/snap-before
//   node scripts/style-snapshot.mjs http://localhost:4181/ /tmp/snap-after
//   node scripts/style-snapshot.mjs --diff /tmp/snap-before /tmp/snap-after
//
// Each scenario (a URL, a width, optional clicks, screen or print) records every element's
// computed style and its ::before / ::after, then the same while hovering and while
// keyboard-focusing each interactive element (one per distinct tag + class list).
// Transitions are off (reduced motion), so hover states are read settled.
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const WIDE = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 820, height: 1000 };

/** @type {{ name: string, url: string, size?: {width:number,height:number}, media?: 'print', act?: (page: import('@playwright/test').Page) => Promise<void> }[]} */
const SCENARIOS = [
  { name: 'products-cards', url: '' },
  { name: 'products-cards-phone', url: '', size: PHONE },
  { name: 'products-cards-tablet', url: '', size: TABLET },
  { name: 'products-list', url: '?view=list' },
  { name: 'products-list-phone', url: '?view=list', size: PHONE },
  { name: 'products-grouped', url: '?view=list&group=crop' },
  { name: 'products-grouped-cards', url: '?group=purpose' },
  { name: 'products-filtered', url: '?purpose=fungicide&signal=caution&q=thiram' },
  { name: 'products-empty', url: '?q=zzzzzzzz' },
  {
    name: 'products-scrolled',
    url: '?view=list',
    act: async (page) => {
      await page.mouse.wheel(0, 1600);
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'products-filter-popup',
    url: '',
    act: (page) => page.getByRole('button', { name: /^Crop/ }).first().click(),
  },
  {
    name: 'products-sort-popup',
    url: '',
    act: (page) => page.getByRole('combobox', { name: /Sort/ }).first().click(),
  },
  {
    name: 'products-download-menu',
    url: '',
    act: (page) =>
      page
        .getByRole('button', { name: /Download/ })
        .first()
        .click(),
  },
  {
    name: 'products-phone-filters',
    url: '',
    size: PHONE,
    act: (page) =>
      page
        .getByRole('button', { name: /^Filters/ })
        .first()
        .click(),
  },
  { name: 'product-dialog', url: '?product=264-929' },
  { name: 'product-dialog-phone', url: '?product=264-929', size: PHONE },
  { name: 'ingredients-cards', url: '?tab=ingredients' },
  { name: 'ingredients-cards-phone', url: '?tab=ingredients', size: PHONE },
  { name: 'ingredients-list', url: '?tab=ingredients&view=list&group=type' },
  {
    name: 'ingredients-filters',
    url: '?tab=ingredients',
    act: (page) =>
      page
        .getByRole('button', { name: /^Filters/ })
        .first()
        .click(),
  },
  { name: 'ingredient-dialog', url: '?ingredient=thiram' },
  { name: 'matrix-empty', url: '?tab=matrix' },
  { name: 'matrix', url: '?tab=matrix&compare=264-929,70506-625' },
  { name: 'matrix-phone', url: '?tab=matrix&compare=264-929,70506-625', size: PHONE },
  { name: 'guide', url: '?tab=guide' },
  { name: 'guide-phone', url: '?tab=guide', size: PHONE },
  { name: 'data', url: '?tab=data' },
  { name: 'data-phone', url: '?tab=data', size: PHONE },
  { name: 'compare-bar', url: '?compare=264-929,70506-625' },
  { name: 'embed', url: '?embed' },
  { name: 'print-products', url: '?view=list', media: 'print' },
  { name: 'print-matrix', url: '?tab=matrix&compare=264-929,70506-625', media: 'print' },
  { name: 'print-dialog', url: '?product=264-929', media: 'print' },
];

const INTERACTIVE =
  'button, a[href], summary, input, select, label, [role="option"], [role="menuitem"], [role="tab"], [tabindex="0"], tr';

/** In the page: every element's computed style (interned), keyed by a DOM path. */
function captureInPage({ selector, rootOnly }) {
  const table = (window.__snapTable ??= new Map());
  const intern = (decl) => {
    const props = {};
    for (let i = 0; i < decl.length; i++) {
      const p = decl[i];
      props[p] = decl.getPropertyValue(p);
    }
    const key = JSON.stringify(props);
    if (!table.has(key)) table.set(key, table.size);
    return table.get(key);
  };
  const pathOf = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      let i = 1;
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling)
        if (s.tagName === e.tagName) i++;
      parts.unshift(
        e.id ? `${e.tagName.toLowerCase()}#${e.id}` : `${e.tagName.toLowerCase()}:${i}`,
      );
    }
    return parts.join('>');
  };
  const els = rootOnly
    ? (() => {
        const target = document.querySelector(selector);
        if (!target) return [];
        const set = new Set([target, ...target.querySelectorAll('*')]);
        for (let e = target.parentElement; e; e = e.parentElement) set.add(e);
        return [...set];
      })()
    : [document.documentElement, ...document.querySelectorAll('body *')];
  const out = {};
  for (const el of els) {
    if (el.closest('svg') && el.tagName !== 'svg') continue;
    const key = pathOf(el);
    const entry = { s: intern(getComputedStyle(el)) };
    const cls = el.getAttribute('class');
    if (cls) entry.c = cls.trim().replace(/\s+/g, '.');
    for (const pseudo of ['::before', '::after']) {
      const d = getComputedStyle(el, pseudo);
      if (d.content && d.content !== 'none' && d.content !== 'normal') entry[pseudo] = intern(d);
    }
    out[key] = entry;
  }
  return out;
}

/** In the page: the interned styles, by id (a file's ids resolve against its own table). */
function styleTable() {
  const styles = [];
  for (const [k, i] of window.__snapTable) styles[i] = JSON.parse(k);
  return styles;
}

async function settle(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}

async function capture(baseUrl, outDir) {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const only = process.env.SNAP_ONLY ? new RegExp(process.env.SNAP_ONLY) : null;
  const queue = SCENARIOS.filter((sc) => !only || only.test(sc.name));
  const worker = async () => {
    for (let sc = queue.shift(); sc; sc = queue.shift())
      await scenario(browser, baseUrl, outDir, sc);
  };
  await Promise.all(Array.from({ length: Number(process.env.SNAP_JOBS) || 4 }, worker));
  await browser.close();
}

async function scenario(browser, baseUrl, outDir, sc) {
  const context = await browser.newContext({
    viewport: sc.size ?? WIDE,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  if (sc.media) await page.emulateMedia({ media: sc.media });
  await page.goto(baseUrl + sc.url);
  await settle(page);
  if (sc.act) {
    await sc.act(page);
    await settle(page);
  }
  const base = await page.evaluate(captureInPage, { selector: 'body', rootOnly: false });
  const states = {};
  if (!sc.media) {
    // Interactive elements: one per distinct tag + class list, in document order.
    const targets = await page.evaluate((sel) => {
      const seen = new Set();
      const picks = [];
      document.querySelectorAll(sel).forEach((el, i) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const sig = el.tagName + '.' + [...el.classList].sort().join('.');
        if (seen.has(sig)) return;
        seen.add(sig);
        el.setAttribute('data-snap', String(i));
        picks.push(String(i));
      });
      return picks;
    }, INTERACTIVE);
    for (const id of targets) {
      const sel = `[data-snap="${id}"]`;
      const loc = page.locator(sel);
      try {
        await loc.scrollIntoViewIfNeeded({ timeout: 1000 });
        await loc.hover({ timeout: 1000, force: true });
        states['hover ' + id] = await page.evaluate(captureInPage, {
          selector: sel,
          rootOnly: true,
        });
        await page.mouse.move(0, 0);
        await page.keyboard.press('Shift');
        await page.evaluate((s) => document.querySelector(s)?.focus(), sel);
        states['focus ' + id] = await page.evaluate(captureInPage, {
          selector: sel,
          rootOnly: true,
        });
        await page.evaluate(() => document.activeElement?.blur?.());
      } catch {
        // Covered or detached elements are skipped (the same ones in both runs).
      }
    }
  }
  const styles = await page.evaluate(styleTable);
  writeFileSync(join(outDir, sc.name + '.json'), JSON.stringify({ styles, base, states }));
  process.stdout.write(
    `${sc.name}: ${Object.keys(base).length} elements, ${Object.keys(states).length} states\n`,
  );
  await context.close();
}

/** A difference nobody can see: custom properties, the colour of a border or outline that
 *  isn't drawn, background placement without an image. */
function invisible(p, x, y) {
  if (p.startsWith('--')) return true;
  const border = p.match(/^(border-.+)-color$/);
  if (border) return x[border[1] + '-width'] === '0px' && y[border[1] + '-width'] === '0px';
  if (p === 'outline-color') return x['outline-style'] === 'none' && y['outline-style'] === 'none';
  if (/^background-(position|size|repeat|origin|clip|attachment)/.test(p))
    return x['background-image'] === 'none' && y['background-image'] === 'none';
  return false;
}

function diffMaps(a, b, sa, sb, label, report) {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!(key in a) || !(key in b)) {
      report.push(`${label} ${key}: ${key in a ? 'removed' : 'added'}`);
      continue;
    }
    for (const part of ['s', '::before', '::after']) {
      const x = sa[a[key][part]] ?? {};
      const y = sb[b[key][part]] ?? {};
      const lines = new Set();
      for (const p of new Set([...Object.keys(x), ...Object.keys(y)])) {
        if (x[p] === y[p] || invisible(p, x, y)) continue;
        // One line for the sides of a box property (border-top-color … -> border-*-color).
        const name = p.replace(
          /-(top|right|bottom|left|block-start|block-end|inline-start|inline-end)(?=-|$)/,
          '-*',
        );
        const cls = a[key].c ? ` (.${a[key].c})` : '';
        lines.add(
          `${label} ${key}${cls}${part === 's' ? '' : part} { ${name}: ${x[p]} -> ${y[p]} }`,
        );
      }
      report.push(...lines);
    }
  }
}

/** Lines shown per scenario (SNAP_LIMIT, default 200). */
const LIMIT = Number(process.env.SNAP_LIMIT) || 200;

function diff(dirA, dirB, limit = LIMIT) {
  let total = 0;
  const inB = new Set(readdirSync(dirB));
  for (const file of readdirSync(dirA).filter((f) => f.endsWith('.json') && inB.has(f))) {
    const a = JSON.parse(readFileSync(join(dirA, file), 'utf8'));
    const b = JSON.parse(readFileSync(join(dirB, file), 'utf8'));
    const report = [];
    diffMaps(a.base, b.base, a.styles, b.styles, '', report);
    for (const state of new Set([...Object.keys(a.states), ...Object.keys(b.states)])) {
      if (!a.states[state] || !b.states[state]) {
        report.push(`[${state}] only in ${a.states[state] ? 'A' : 'B'}`);
        continue;
      }
      diffMaps(a.states[state], b.states[state], a.styles, b.styles, `[${state}]`, report);
    }
    total += report.length;
    if (report.length) {
      console.log(`\n## ${file} (${report.length})`);
      for (const line of report.slice(0, limit)) console.log(line);
      if (report.length > limit) console.log(`… ${report.length - limit} more`);
    }
  }
  console.log(`\n${total} differences`);
  process.exitCode = total ? 1 : 0;
}

/** Layout knock-on effects (positions and sizes moving because something else changed). */
const GEOMETRY =
  /^(top|left|right|bottom|width|height|block-size|inline-size|inset-.*|(min|max)-(block|inline)-size|transform|grid-template-(rows|columns)|perspective-origin|transform-origin|d|x|y|cx|cy|r)$/;
/** Longhands that just repeat `color` or a border property. */
const ECHOES =
  /^(caret-color|column-rule-color|row-rule-color|text-emphasis-color|-webkit-text-(fill|stroke)-color|text-decoration-color|border-(start|end)-.*|outline-offset|scroll-padding-\*)$/;

/**
 * --summary: one line per (state, element tag + classes, property, before -> after) with a
 * count, sizes and positions left out: what a reviewer reads to judge a change.
 */
function summary(dirA, dirB) {
  const lines = [];
  const log = console.log;
  console.log = (line) => lines.push(String(line));
  try {
    diff(dirA, dirB, Infinity);
  } finally {
    console.log = log;
  }
  const counts = new Map();
  const re =
    /^(?:\[(hover|focus) \d+\] )?(\S*?)(?: \(\.([^)]*)\))?(::\w+)? \{ ([\w*-]+): (.*) -> (.*) \}$/;
  for (const line of lines) {
    const m = line.trim().match(re);
    if (!m) continue;
    const [, state = '-', path, cls = '', pseudo = '', prop, from, to] = m;
    if (GEOMETRY.test(prop) || ECHOES.test(prop)) continue;
    const tag = path
      .split('>')
      .at(-1)
      .replace(/[:#].*/, '');
    const name = `${tag}.${cls.replace(/\.?svelte-[a-z0-9]+/g, '')}${pseudo}`;
    const key = `${state}\t${name}\t${prop}: ${from} -> ${to}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const sorted = [...counts].sort(([a], [b]) => a.split('\t')[1].localeCompare(b.split('\t')[1]));
  for (const [key, n] of sorted) console.log(`${n}\t${key}`);
  console.log(`\n${counts.size} distinct changes (sizes and positions left out)`);
}

const [first, a, b] = process.argv.slice(2);
if (first === '--diff') diff(a, b);
else if (first === '--summary') summary(a, b);
else if (first && a) await capture(first, a);
else
  console.error(
    'usage: style-snapshot.mjs <base-url> <out-dir> | --diff|--summary <dir-a> <dir-b>',
  );
