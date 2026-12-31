# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm ci
npm run dev                  # dev server, reads ./data and writes to the real data branch
npm run check                # svelte-check / TypeScript
npm test                     # Vitest, once
npm test -- filter           # one test file, matched by path
npm run build                # static build into build/, needs ./data
```

The build reads recipes from `./data`, a worktree of the `data` branch: `git worktree add data data`.
Run `git -C data pull` before relying on it, because the app commits to `origin/data`.

## Architecture

SvelteKit 3 (static adapter), TypeScript, Tailwind 4, Vitest, on GitHub Pages with **no backend: this repository is the database**.

- `master` holds code only. Recipes live on the orphan branch `data` as `recipes/<id>/recipe.json` (`RecipeData` in `src/lib/models.ts`) plus the PDF and optionally a thumbnail. Never commit recipes to `master`.
- SvelteKit 3 differs from 2: config is in `vite.config.ts` (no `svelte.config.js`), there is no `$lib` alias, and `tsconfig.json` extends `$app/tsconfig`.
- `src/routes/recipes.json/+server.ts` generates the published list at build time. Visitors read that; signed-in users see it first and then the live state of `data` (`loadRecipes`).
- `src/lib/recipeStore.ts` does all writes through the Git Data API: one commit per save, rebuilt and retried if the branch moved, followed by a `repository_dispatch` that runs `.github/workflows/deploy.yml`.
- Pushing to `data` by hand does not deploy; run the "Deploy" workflow.

## Things that are easy to get wrong

- **A local dev server writes to the real recipes.** Use `DATA_REF=<other branch> npm run dev` to try out saving.
- **The folder name is the recipe's identity** and is fixed at creation; renaming changes only `name`.
- **Branch name:** every GitHub API read and write must name `DATA_REF`, since the API defaults to `master`.
- Names and tags are mostly German, some Russian: keep UTF-8 handling and URL-encode path segments (`src/lib/urls.ts`).
