import { afterEach, describe, expect, it, vi } from 'vitest';
import { publishDraft } from './pageStore';
import type { RecipePage } from './recipePage';

const page: RecipePage = { version: 1, language: 'de', ingredients: [], steps: [] };

/** Saves a draft of an existing recipe, picking the picture of the source, and returns the commit. */
async function publishSourcePicture(image?: string) {
	let tree: { path: string; sha: string | null }[] = [];
	const recipe = { name: 'Chili', tags: ['a'], categories: ['dinner'], carbs: [], kitchens: [], pdf: 'c.pdf', image };

	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		if (url.includes('/git/ref/')) return Response.json({ object: { sha: 'head' } });
		if (url.includes('/git/commits/head')) return Response.json({ tree: { sha: 'tree' } });
		if (url.includes('/contents/drafts/')) return Response.json([{ name: 'image-1.webp', sha: 'source' }]);
		if (url.includes('recipe.json?')) return Response.json({ content: btoa(JSON.stringify(recipe)) });
		if (url.endsWith('/git/trees')) tree = JSON.parse(init.body as string).tree;
		return Response.json({ sha: 'new' });
	});

	await publishDraft(
		't',
		{ id: 'd', job: { kind: 'pdf', source: 'c.pdf', recipe: 'Chili', created: '', status: 'ready' } },
		{ name: 'Chili', tags: ['a'], categories: ['dinner'], carbs: [], kitchens: [], page, picture: 'image-1.webp' }
	);
	return tree;
}

afterEach(() => vi.unstubAllGlobals());

describe('publishing a draft', () => {
	it('never replaces the picture of a recipe with one from the source', async () => {
		const tree = await publishSourcePicture('thumbnail.webp');
		expect(tree.filter((entry) => entry.path.includes('thumbnail'))).toEqual([]);
	});

	it('uses the picture from the source for a recipe without one', async () => {
		const tree = await publishSourcePicture();
		expect(tree.find((entry) => entry.sha === 'source')?.path).toMatch(/thumbnail-\d+\.webp$/);
	});
});
