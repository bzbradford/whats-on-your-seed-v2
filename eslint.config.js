import js from '@eslint/js';
import ts from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
import globals from 'globals';
import svelteConfig from './svelte.config.js';
import { readdirSync, readFileSync } from 'node:fs';

/** Class names in a block of CSS (comments left out). */
function classNames(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(
    (m) => m[1],
  );
}

/** A component's <style> blocks, and the class names they style: `global` (`:global(.x)`,
 *  usable anywhere) and `scoped` (only in that component). */
function componentStyles(file) {
  const styles = [...readFileSync(file, 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
    .map((m) => m[1])
    .join('\n');
  const global = [...styles.matchAll(/:global\(([^)]*)\)/g)].flatMap((m) => classNames(m[1]));
  return { global, scoped: classNames(styles) };
}

const svelteFiles = [
  ...readdirSync('src/components')
    .filter((f) => f.endsWith('.svelte'))
    .map((f) => `src/components/${f}`),
  ...readdirSync('src/components/ui')
    .filter((f) => f.endsWith('.svelte'))
    .map((f) => `src/components/ui/${f}`),
  ...readdirSync('src')
    .filter((f) => f.endsWith('.svelte'))
    .map((f) => `src/${f}`),
];

/** Class names usable in any file: the stylesheets in src/styles/ and every component's
 *  `:global(.x)`. A component's scoped rules only count in that component. */
const sharedClasses = [
  ...readdirSync('src/styles')
    .filter((f) => f.endsWith('.css'))
    .flatMap((f) => classNames(readFileSync(`src/styles/${f}`, 'utf8'))),
  ...svelteFiles.flatMap((f) => componentStyles(f).global),
];

/** The no-unknown-classes rule for one set of styled names (anything else must be a
 *  Tailwind utility). */
const unknownClasses = (names) => [
  'error',
  { ignore: [...new Set(names)].map((name) => `^${name}$`) },
];

export default ts.config(
  {
    ignores: [
      '.claude/',
      '.wrangler/',
      'dist/',
      'dist-standalone/',
      'public/',
      'legacy/',
      'pipeline/',
      'test-results/',
      'tmp/',
      'playwright-report/',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    files: ['scripts/**/*.{js,mjs}', '*.config.js', '*.config.ts', 'tests/**/*.ts'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: ['.svelte'],
        parser: ts.parser,
        svelteConfig,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Tailwind (as in the ROI app): v4's own spelling of a class, no deprecated, duplicate or
    // conflicting classes. Prettier's Tailwind plugin sorts them. Every class must be a
    // utility or styled by our own CSS (src/styles/, a `:global()` rule, or the file's own
    // scoped <style>), class strings in `…Class` constants included: tests find
    // elements by role or data-testid, not by unstyled classes. (svelte-check flags the
    // reverse, a scoped rule nothing uses.)
    files: ['src/**/*.{svelte,ts}'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: {
      'better-tailwindcss': {
        entryPoint: 'src/app.css',
        // Also check class strings kept in constants named `…Class` / `…Classes`.
        selectors: {
          extends: [{ kind: 'variable', name: '^.*Class(es)?$', match: [{ type: 'strings' }] }],
        },
      },
    },
    rules: {
      'better-tailwindcss/enforce-canonical-classes': 'error',
      'better-tailwindcss/no-deprecated-classes': 'error',
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/no-conflicting-classes': 'error',
      'better-tailwindcss/no-unnecessary-whitespace': 'error',
      'better-tailwindcss/no-unknown-classes': unknownClasses(sharedClasses),
    },
  },
  // Each component may also use the classes its own scoped <style> styles.
  ...svelteFiles.map((file) => ({
    files: [file],
    rules: {
      'better-tailwindcss/no-unknown-classes': unknownClasses([
        ...sharedClasses,
        ...componentStyles(file).scoped,
      ]),
    },
  })),
  {
    // Build scripts report progress to the console.
    files: ['scripts/**/*.{js,mjs}'],
    rules: { 'no-console': 'off' },
  },
);
