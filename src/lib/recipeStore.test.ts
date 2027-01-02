import { afterEach, describe, expect, it, vi } from 'vitest';
import { addRecipe, deleteRecipe, freeFolderName, setFavorite, updateRecipe } from './recipeStore';

interface TreeEntry {
	path: string;
	sha: string | null;
}

const base64 = (text: string) => Buffer.from(text).toString('base64');
const stored = { name: 'Käse', tags: ['a'], categories: ['dinner'], carbs: [], kitchens: [], pdf: 'old.pdf', image: 'old.jpg' };

/** A minimal stand-in for the GitHub API that records what gets committed. */
function fakeGitHub({ rejectedRefUpdates = 0, dispatchFails = false, recipe = stored as object } = {}) {
	const blobs: string[] = [];
	const trees: TreeEntry[][] = [];
	const calls: string[] = [];
	let refUpdates = 0;

	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		const path = url.replace('https://api.github.com/repos/SquigglyRoman/recipe-store', '');
		const body = init.body ? JSON.parse(init.body as string) : undefined;
		calls.push(`${init.method} ${path}`);

		if (path === '/git/ref/heads/data') return Response.json({ object: { sha: 'head' } });
		if (path === '/git/commits/head') return Response.json({ tree: { sha: 'tree' } });
		if (path.startsWith('/contents/recipes?')) {
			return Response.json([{ name: 'Käse', type: 'dir' }]);
		}
		if (path.includes('recipe.json?')) {
			return Response.json({ content: base64(JSON.stringify(recipe)) });
		}
		if (path.startsWith('/contents/recipes/')) {
			return Response.json(['old.pdf', 'old.jpg', 'recipe.json'].map((name) => ({ name })));
		}
		if (path === '/git/blobs') {
			blobs.push(Buffer.from(body.content, 'base64').toString());
			return Response.json({ sha: `blob${blobs.length - 1}` });
		}
		if (path === '/git/trees') {
			trees.push(body.tree);
			return Response.json({ sha: 'newTree' });
		}
		if (path === '/git/commits') return Response.json({ sha: 'newCommit' });
		if (path === '/git/refs/heads/data') {
			return ++refUpdates <= rejectedRefUpdates
				? new Response('{}', { status: 422 })
				: Response.json({});
		}
		if (path === '/dispatches') {
			return new Response(null, { status: dispatchFails ? 403 : 204 });
		}
		throw new Error(`Unexpected request ${path}`);
	});

	const written = () =>
		Object.fromEntries(
			trees.at(-1)!.map(({ path, sha }) => [path, sha && blobs[Number(sha.slice(4))]])
		);
	return { calls, written };
}

afterEach(() => vi.unstubAllGlobals());

describe('saving', () => {
	it('adds a recipe in one commit and triggers a rebuild', async () => {
		const api = fakeGitHub();
		const result = await addRecipe(
			't',
			{ name: ' Käse ', tags: ['x', ' x', ''], categories: ['dessert', 'lunch'], carbs: [], kitchens: [] },
			{ pdf: new File(['PDF'], 'r.pdf') }
		);

		expect(result.rebuildTriggered).toBe(true);
		const files = api.written();
		expect(files['recipes/Käse 2/r.pdf']).toBe('PDF');
		expect(JSON.parse(files['recipes/Käse 2/recipe.json']!)).toEqual({
			name: 'Käse',
			tags: ['x'],
			categories: ['lunch', 'dessert'], carbs: [], kitchens: [],
			pdf: 'r.pdf'
		});
		expect(api.calls.filter((call) => call === 'POST /git/commits')).toHaveLength(1);
		expect(api.calls.at(-1)).toBe('POST /dispatches');
	});

	it('replaces the PDF and keeps the image when editing', async () => {
		const api = fakeGitHub();
		await updateRecipe('t', 'Käse', { name: 'Neu', tags: ['b'], categories: ['breakfast'], carbs: [], kitchens: [] }, { pdf: new File(['2'], 'new.pdf') });

		const files = api.written();
		expect(files['recipes/Käse/old.pdf']).toBeNull();
		expect(files['recipes/Käse/new.pdf']).toBe('2');
		expect(files).not.toHaveProperty(['recipes/Käse/old.jpg']);
		expect(JSON.parse(files['recipes/Käse/recipe.json']!)).toMatchObject({
			name: 'Neu',
			categories: ['breakfast'], carbs: [], kitchens: [],
			image: 'old.jpg'
		});
	});

	it('does not delete a file it overwrites', async () => {
		const api = fakeGitHub();
		await updateRecipe('t', 'Käse', { name: 'Käse', tags: ['a'], categories: ['dinner'], carbs: [], kitchens: [] }, { pdf: new File(['2'], 'old.pdf') });
		expect(api.written()['recipes/Käse/old.pdf']).toBe('2');
	});

	it.each([
		[true, { ...stored, favorite: true }],
		[false, stored]
	])('sets favorite to %s without touching anything else', async (favorite, expected) => {
		const api = fakeGitHub({ recipe: { ...stored, favorite: !favorite } });
		await setFavorite('t', { id: 'Käse', ...stored, categories: ['dinner'], carbs: [], kitchens: [] }, favorite);
		const files = api.written();
		expect(Object.keys(files)).toEqual(['recipes/Käse/recipe.json']);
		expect(JSON.parse(files['recipes/Käse/recipe.json']!)).toEqual(expected);
	});

	it('keeps a favorite when editing', async () => {
		const api = fakeGitHub({ recipe: { ...stored, favorite: true } });
		await updateRecipe('t', 'Käse', { name: 'Neu', tags: ['a'], categories: ['dinner'], carbs: [], kitchens: [] }, {});
		expect(JSON.parse(api.written()['recipes/Käse/recipe.json']!).favorite).toBe(true);
	});

	it('deletes every file of a recipe', async () => {
		const api = fakeGitHub();
		await deleteRecipe('t', { id: 'Käse', ...stored, categories: ['dinner'], carbs: [], kitchens: [] });
		expect(api.written()).toEqual({
			'recipes/Käse/old.pdf': null,
			'recipes/Käse/old.jpg': null,
			'recipes/Käse/recipe.json': null
		});
	});

	it('retries when the branch moved in the meantime', async () => {
		const api = fakeGitHub({ rejectedRefUpdates: 1 });
		await deleteRecipe('t', { id: 'Käse', ...stored, categories: ['dinner'], carbs: [], kitchens: [] });
		expect(api.calls.filter((call) => call === 'GET /git/ref/heads/data')).toHaveLength(2);
	});

	it('gives up after three attempts', async () => {
		fakeGitHub({ rejectedRefUpdates: 3 });
		await expect(deleteRecipe('t', { id: 'Käse', ...stored, categories: ['dinner'], carbs: [], kitchens: [] })).rejects.toThrow('422');
	});

	it('still succeeds when only the rebuild trigger fails', async () => {
		fakeGitHub({ dispatchFails: true });
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await expect(deleteRecipe('t', { id: 'Käse', ...stored, categories: ['dinner'], carbs: [], kitchens: [] })).resolves.toEqual({
			rebuildTriggered: false
		});
	});
});

describe('freeFolderName', () => {
	it.each([
		['Curry', [], 'Curry'],
		['Curry', ['curry', 'Curry 2'], 'Curry 3'],
		['a/b', [], 'a-b'],
		['..', [], 'recipe']
	])('%s with %j taken', (name, taken, expected) => {
		expect(freeFolderName(name, taken)).toBe(expected);
	});
});
