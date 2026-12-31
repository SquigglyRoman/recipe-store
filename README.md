# recipe-store
![recipe-store logo](./static/logo.png)

Use a GitHub repository to store and search recipes.

## Features

* Browse and search recipes by name and tags, without logging in
* Add, edit and delete recipes (needs a GitHub token)

## How it works

A static SvelteKit site hosted on GitHub Pages. There is no server: the repository is the database.

* `master` holds the code.
* `data` is an orphan branch holding the recipes: one folder per recipe with `recipe.json`
  (name, tags, meal categories, file names), the PDF and optionally a thumbnail.
* The recipe list is generated from `data` at build time. Signed-in users read the branch directly,
  so they see changes at once.
* Each save is a single commit on `data`, followed by a `repository_dispatch` event that rebuilds
  and deploys the site. Pushing to `data` by hand does not; run the "Deploy" workflow instead.

## Development

```bash
git worktree add data data   # the build reads the recipes from ./data
npm ci
npm run dev
npm run check
npm test
```

A dev server writes to the real `data` branch. Set `DATA_REF=<some other branch>` to avoid that.

## Security and access

Editing needs a [personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens).
Use a fine-grained token limited to this repository with "Contents: read and write". It is kept in the
browser's local storage, so anyone with access to that browser can use it.
