import js from '@eslint/js';
import ts from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
import globals from 'globals';
import svelteConfig from './svelte.config.js';
import { readdirSync, readFileSync } from 'node:fs';

/** Class names our own CSS styles: the stylesheets in src/styles/ and every component's
 *  <style> (scoped rules and `:global(.x)`). Anything else in a class list must be a
 *  Tailwind utility. */
function styledClasses() {
  const read = (dir, ext) =>
    readdirSync(dir)
      .filter((f) => f.endsWith(ext))
      .map((f) => readFileSync(`${dir}/${f}`, 'utf8'));
  const css = [
    ...read('src/styles', '.css'),
    ...[...read('src/components', '.svelte'), ...read('src', '.svelte')].flatMap((svelte) =>
      [...svelte.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]),
    ),
  ];
  const names = new Set();
  for (const text of css)
    for (const [, name] of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g))
      names.add(name);
  return [...names];
}

export default ts.config(
  {
    ignores: [
      '.claude/',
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
    // utility or styled by our own CSS (a component's <style>, src/styles/): tests find
    // elements by role or data-testid, not by unstyled classes. (svelte-check flags the
    // reverse, a scoped rule nothing uses.)
    files: ['src/**/*.{svelte,ts}'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: { 'better-tailwindcss': { entryPoint: 'src/app.css' } },
    rules: {
      'better-tailwindcss/enforce-canonical-classes': 'error',
      'better-tailwindcss/no-deprecated-classes': 'error',
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/no-conflicting-classes': 'error',
      'better-tailwindcss/no-unnecessary-whitespace': 'error',
      'better-tailwindcss/no-unknown-classes': [
        'error',
        { ignore: styledClasses().map((name) => `^${name}$`) },
      ],
    },
  },
  {
    // Build scripts report progress to the console.
    files: ['scripts/**/*.{js,mjs}'],
    rules: { 'no-console': 'off' },
  },
);
