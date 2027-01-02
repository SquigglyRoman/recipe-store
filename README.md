# recipe-store
![recipe-store logo](./static/logo.png)

Use a GitHub repository to store and search recipes.

## Features

* Browse and search recipes by name, tags, carbs and kitchen, and recipe pages by their text, without logging in
* Add, edit and delete recipes (needs a GitHub token)
* Experimental: recipe pages with scaling and unit conversion, read from a PDF or a link by Claude

## How it works

A static SvelteKit site hosted on GitHub Pages. There is no server: the repository is the database.

* `master` holds the code.
* `data` is an orphan branch holding the recipes: one folder per recipe with `recipe.json`
  (name, tags, meal categories, carbs, kitchens, file names), the PDF and optionally a thumbnail.
* The recipe list is generated from `data` at build time. Signed-in users read the branch directly,
  so they see changes at once.
* Each save is a single commit on `data`, followed by a `repository_dispatch` event that rebuilds
  and deploys the site. Pushing to `data` by hand does not; run the "Deploy" workflow instead.

## Recipe pages (experimental)

"Try out the AI assistant" turns a PDF or a link into a page: the app commits the input to `drafts/` on
`data` and triggers the "Read recipe" workflow, which runs Claude Code on it. The result is reviewed in
the app and only then saved as `recipes/<id>/page.json`. Optional instructions ("replace the butter with
oil") can be given with it; they are stored in the draft.

One-time setup, so the workflow can use a Claude Pro or Max subscription:

```bash
claude setup-token                          # valid for one year
gh secret set CLAUDE_CODE_OAUTH_TOKEN       # paste it
```

Subscription credentials may only serve the owner's own requests; if others should add recipes this way,
their processing needs an API key instead. Runs count against the subscription's usage limits. The
repository is public, so drafts and pages are too, which may matter for copyrighted recipe text.

Existing recipes can be converted locally, in batches (needs `poppler-utils`, ImageMagick and a signed-in
`claude`). Each becomes a draft to review in the app:

```bash
git -C data pull
npm run convert -- "Borsch" "Kundjumi"
git -C data add drafts && git -C data commit -m "Add drafts" && git -C data push origin HEAD:data
```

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
