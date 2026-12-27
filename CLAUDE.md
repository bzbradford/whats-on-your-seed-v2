# What's on Your Seed v2

A searchable database of EPA-registered seed treatments for the Crop Protection Network (CPN): a static Svelte app fed by a weekly Python pipeline. It began as a rebuild of a one-page tool from another repo, which is a reference only.

It is one of the CPN tools, served together at https://tools.cpn-tools.workers.dev. `../cpn-tools-site/CLAUDE.md` describes the set, how the repos depend on each other and the conventions they share; its `PLAN.md` is the plan for them together. Read both before work that touches more than this app.

## Documentation

- `PLAN.md`: what's live, what's in progress, open questions. Read it at the start of a session and update it at the end. Keep it lean: no finished work, no session notes.
- `docs/plans/<n>-<feature>.md`: one plan per major feature, numbered in order, with a line in `PLAN.md`. When it ships, move lasting decisions to `docs/decisions.md`.
- `docs/decisions.md`: settled decisions and research. Check it before reopening a question.
- `docs/styling.md`: **read before changing styles, sticky parts or Bits UI controls.**
- `pipeline/README.md`: **read before changing the pipeline or its reference data.**
- `docs/history/`: the original build plan, handoffs and Tailwind migration notes. Not maintained; search it only for why something was done.
- `README.md`: for CPN reviewers and other non-developers. When a user-facing feature, data behaviour or build target changes, update "Features" (mark new items _(v2)_) and, if it differs from the original tool, "Changes from the original", in the same change.
- `tmp/session-log.md`: gitignored running log of what was done and dead ends. Append as you work.

Each module's header comment says what it does; keep it current instead of describing files here.

## Layout

- `src/lib/`: all business logic, framework-free TypeScript. `app-state.svelte.ts` is the only runes module.
- `src/components/`: one component per tab (`ProductsTab`, `MatrixTab`, `IngredientsTab`, `GuideTab`, `DataTab`) and their parts; `ui/` holds the shared primitives.
- `src/app.css`: the only stylesheet entry (tokens, breakpoints, layers); shared sheets in `src/styles/`.
- `tests/unit/` (Vitest), `tests/e2e/` (Playwright, helpers in `fixture.ts`), `pipeline/tests/` (pytest).
- `pipeline/`: Python, uv. `pipeline/reference/` holds the hand-curated inputs.
- `public/data/`: pipeline output, committed by the weekly job. **Never hand-edit it.**
- `legacy/`: the original app, frozen until cutover. Don't edit it.

## Architecture

- **Stack:** Svelte 5 (runes only), Vite, strict TypeScript, Tailwind v4, Bits UI, pnpm. Static output, no backend.
- **Two builds from one codebase:** the website (with a `?embed` layout for iframes), and a standalone HTML file with the catalog built in, which polls the website for newer data.
- **Deploy:** every push to `main` goes live, on Cloudflare and GitHub Pages. One build serves its own address and `/seed-treatments/` on the tools site (`src/lib/tools-site.ts`), and will move to AWS: keep it host-neutral.
- **Shared look:** the tokens, fonts, toolbar and title band come from `@cpn/ui` (`../cpn-tools-site/packages/cpn-ui`), pinned to a commit in `package.json`; this app's own tokens and parts are here.

## How to work

- **Plan first** when a change touches the pipeline or data, spans several components, or involves a real design choice. Keep plans short: recommendation first, then numbered questions with your suggested answers. Prefer the simplest change that fits the existing code. Small, clear fixes can go straight ahead.
- **Stay in scope, but keep your eyes open.** Fix small, related problems in passing; mention the rest so they can be planned.
- **Branches:** work on `main` unless the scope justifies a branch, and ask first.
- **Frontend changes:** make the change, run `pnpm check` and `pnpm test`, then hand over: what changed, where to look in the user's dev server (tab, width), what you didn't verify. The user reviews there, so don't produce screenshot sets. Wait for feedback before writing e2e tests, running `pnpm test:e2e`, or committing.
- **Tests:** unit tests for `src/lib/` are written with the code. Behaviour, data and accessibility changes ship with their tests, e2e once the behaviour has settled.
- **Larger scopes:** once the user is happy, suggest an agent review of the final diff before committing.

## Rules

- **Content correctness matters:** this is pesticide registration data. Keep the disclaimers, sources, and "missing" or "unreviewed" flags.
- **Logic stays out of `.svelte` files.** Put it in `src/lib/` with tests; components render state and dispatch.
- **No root-absolute URLs and no CDN resources.** Use relative or `import.meta.env.BASE_URL` paths, and bundle everything.
- **The app must work in a cross-origin iframe:** wrap `localStorage` in try/catch, open outbound links with `target="_blank"`, and scroll through `scroller()` in `sticky.ts`.
- **Styling:** use the tokens (`@cpn/ui`'s and those in `app.css`) and the shared looks in `src/components/ui/`. A scoped rule and a utility must never set the same property on one element.
- **Classes are for styling,** never test or script hooks. Tests find elements by role, label or text, then `data-testid`, through the helpers in `fixture.ts`. For hidden or count-0 checks use a test id or `includeHidden: true`, so a role locator can't pass by matching nothing.
- **Links are a contract.** Old shared URLs must keep working; the parameters are listed at the top of `url-state.ts`.

## Commands

```bash
pnpm dev                # dev server
pnpm check              # svelte-check, fails on any warning
pnpm test               # unit tests
pnpm lint / format      # Prettier + ESLint (lint is the pre-commit hook)
pnpm verify             # lint + check + unit tests + both builds
pnpm test:e2e           # both builds, then Playwright on port 4173 (E2E_PORT to change)
pnpm build:standalone   # the offline file -> dist-standalone/index.html
cd pipeline && uv run pytest
```

## Gotchas

- Pipeline or reference changes don't reach `public/data/` until **Data update** is run with `force` on GitHub.
- The data job commits to `main` some Mondays: `git pull` before working.
- Use the helpers for names and purposes: `ingredientPurposes()`, `ingredientType()`, `findIngredient()`. They cover older catalogs, including the frozen test fixture.
- `catalog.json` is held in `$state.raw`, never deep-proxied. Don't import it as a module (TypeScript would infer a type from 2.8 MB): use `?raw` and `parseCatalog`.
- Playwright's `webServer` runs `vite preview` directly. Through `pnpm` the server is orphaned and Playwright hangs on exit.
- TypeScript stays on 6.0.x until typescript-eslint and svelte-check support 7.
