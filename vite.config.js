import { svelteDevtools } from '@sveltejs/vite-devtools-svelte';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Two build targets from one codebase:
//   default     -> dist/ for GitHub Pages; the catalog is fetched from data/ at runtime
//   standalone  -> dist-standalone/index.html, one offline file with the catalog inlined
/**
 * Standalone: the favicon links in index.html become data: URLs (the single file has no
 * assets folder beside it; vite-plugin-singlefile inlines scripts and styles only).
 */
const inlineIcons = {
  name: 'inline-icons',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html.replace(/href="(src\/assets\/[\w-]+\.png)"/g, (_, path) => {
        const data = readFileSync(new URL('./' + path, import.meta.url)).toString('base64');
        return `href="data:image/png;base64,${data}"`;
      }),
  },
};

export default defineConfig(({ mode }) => {
  const standalone = mode === 'standalone';
  return {
    plugins: [
      svelteDevtools(),
      tailwindcss(),
      // Vitest compiles runes modules for the client too (see `environments` below).
      svelte(process.env.VITEST ? { dynamicCompileOptions: () => ({ generate: 'client' }) } : {}),
      ...(standalone ? [inlineIcons, viteSingleFile()] : []),
    ],
    base: './',
    resolve: {
      alias: { $data: fileURLToPath(new URL('./public/data', import.meta.url)) },
    },
    // The standalone file embeds the catalog, so don't also copy public/ beside it.
    publicDir: standalone ? false : 'public',
    build: {
      outDir: standalone ? 'dist-standalone' : 'dist',
      // The catalog is a multi-MB string in the standalone bundle; that's expected.
      chunkSizeWarningLimit: standalone ? 8000 : 500,
    },
    // Vitest: Svelte's client runtime (not its server no-ops), so `$effect` and
    // `flushSync` run in the unit tests of the runes glue.
    ...(process.env.VITEST && {
      environments: { ssr: { resolve: { conditions: ['browser'] } } },
    }),
    test: {
      include: ['tests/unit/**/*.test.ts'],
    },
    // Svelte + Vite DevTools dock in `pnpm dev` only (sv add devtools).
    devtools: { apply: 'serve', clientAuth: true },
  };
});
