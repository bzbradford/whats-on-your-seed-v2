import js from '@eslint/js';
import ts from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import svelteConfig from './svelte.config.js';
import { readdirSync, readFileSync } from 'node:fs';

/** Class names styled outside a component's own <style>: the global stylesheets in
 *  src/styles/ and `:global(.x)` rules in any component (a parent styling a child's class). */
function externallyStyledClasses() {
  const read = (dir, ext) =>
    readdirSync(dir)
      .filter((f) => f.endsWith(ext))
      .map((f) => readFileSync(`${dir}/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
  const names = new Set();
  for (const css of read('src/styles', '.css'))
    for (const [, name] of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) names.add(name);
  for (const svelte of read('src/components', '.svelte'))
    for (const [, sel] of svelte.matchAll(/:global\(([^)]*)\)/g))
      for (const [, name] of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) names.add(name);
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
    files: ['scripts/**/*.js', '*.config.js', '*.config.ts', 'tests/**/*.ts'],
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
    // Every class in the markup must be styled somewhere: the component's <style>, a global
    // stylesheet or a parent's :global() rule. Tests find elements by role or data-testid,
    // not by unstyled classes.
    files: ['src/**/*.svelte'],
    rules: {
      'svelte/no-unused-class-name': ['error', { allowedClassNames: externallyStyledClasses() }],
    },
  },
  {
    // Build scripts report progress to the console.
    files: ['scripts/**/*.js'],
    rules: { 'no-console': 'off' },
  },
);
