import { DATA_REF, OWNER, RECIPES_ROOT, REPO } from './config';
import { github, GitHubError, repoPath } from './github';
import {
	cleanCarbs,
	cleanCategories,
	cleanKitchens,
	cleanTags,
	parseRecipe,
	type Carb,
	type Category,
	type Kitchen,
	type Recipe,
	type RecipeData
} from './models';
import { searchText } from './searchText';

export const PAGE_FILE = 'page.json';
export const TEXT_FILE = 'text.txt';

export interface RecipeInput {
	name: string;
	tags: string[];
	categories: Category[];
	carbs: Carb[];
	kitchens: Kitchen[];
	/** Hand-typed ingredients and the like, for search. Undefined leaves it as it is. */
	text?: string;
}

export interface RecipeFiles {
	pdf?: File;
	/** Already shrunk, see `shrinkImage`. Null removes the picture. */
	image?: File | null;
}

export interface SaveResult {
	/** False if the save succeeded but the rebuild of the public site could not be triggered. */
	rebuildTriggered: boolean;
}

/**
 * A file to write (`content`), delete (`null`) or copy from an existing one (`sha`). Paths are
 * relative to the repository root.
 */
export type Change = { path: string; content: Blob | string | null } | { path: string; sha: string };

export interface DirectoryEntry {
	name: string;
	type: 'file' | 'dir';
	sha: string;
}

export function addRecipe(token: string, input: RecipeInput, files: RecipeFiles): Promise<SaveResult> {
	const { pdf, image } = files;
	if (!pdf) return Promise.reject(new Error('A recipe needs a PDF file'));

	return commit(token, `Add recipe: ${input.name.trim()}`, async (head) => {
		const existing = await listDirectory(token, RECIPES_ROOT, head);
		const folder = freeFolderName(
			input.name,
			existing.map((entry) => entry.name)
		);
		const data: RecipeData = {
			name: input.name.trim(),
			tags: cleanTags(input.tags),
			categories: cleanCategories(input.categories),
			carbs: cleanCarbs(input.carbs),
			kitchens: cleanKitchens(input.kitchens),
			pdf: pdfName(pdf),
			image: image?.name
		};
		const changes: Change[] = [
			{ path: recipePath(folder, data.pdf), content: pdf },
			recipeJson(folder, data)
		];
		if (image) changes.push({ path: recipePath(folder, image.name), content: image });
		if (input.text?.trim()) {
			changes.push({ path: recipePath(folder, TEXT_FILE), content: input.text.trim() + '\n' });
		}
		return changes;
	});
}

export function updateRecipe(
	token: string,
	id: string,
	input: RecipeInput,
	files: RecipeFiles
): Promise<SaveResult> {
	return commit(token, `Update recipe: ${input.name.trim()}`, async (head) => {
		const current = await readRecipe(token, id, head);
		const data: RecipeData = {
			...current,
			name: input.name.trim(),
			tags: cleanTags(input.tags),
			categories: cleanCategories(input.categories),
			carbs: cleanCarbs(input.carbs),
			kitchens: cleanKitchens(input.kitchens),
			pdf: files.pdf ? pdfName(files.pdf) : current.pdf,
			image: files.image === null ? undefined : (files.image?.name ?? current.image)
		};
		const changes: Change[] = [recipeJson(id, data)];
		const replace = (file: File | null | undefined, newName?: string, oldName?: string) => {
			if (!file || !newName) return;
			changes.push({ path: recipePath(id, newName), content: file });
			if (oldName && oldName !== newName) {
				changes.push({ path: recipePath(id, oldName), content: null });
			}
		};
		replace(files.pdf, data.pdf, current.pdf);
		replace(files.image, data.image, current.image);
		if (files.image === null && current.image) {
			changes.push({ path: recipePath(id, current.image), content: null });
		}
		if (input.text !== undefined) {
			const text = input.text.trim();
			if (text) {
				changes.push({ path: recipePath(id, TEXT_FILE), content: text + '\n' });
			} else if ((await listRecipe(token, id, head)).some((entry) => entry.name === TEXT_FILE)) {
				changes.push({ path: recipePath(id, TEXT_FILE), content: null });
			}
		}
		return changes;
	});
}

export function setFavorite(token: string, recipe: Recipe, favorite: boolean): Promise<SaveResult> {
	const action = favorite ? 'Add favorite' : 'Remove favorite';
	return commit(token, `${action}: ${recipe.name}`, async (head) => {
		const current = await readRecipe(token, recipe.id, head);
		return [recipeJson(recipe.id, { ...current, favorite })];
	});
}

export function deleteRecipe(token: string, recipe: Recipe): Promise<SaveResult> {
	return commit(token, `Delete recipe: ${recipe.name}`, async (head) => {
		const entries = await listRecipe(token, recipe.id, head);
		return entries.map((entry) => ({ path: recipePath(recipe.id, entry.name), content: null }));
	});
}

/** The current state of the data branch, which may be ahead of the last build of the public site. */
export async function loadRecipes(token: string): Promise<Recipe[]> {
	const folders = (await listDirectory(token, RECIPES_ROOT, DATA_REF))
		.filter((entry) => entry.type === 'dir')
		.map((entry) => entry.name);
	if (!folders.length) return [];

	// One GraphQL request instead of one REST request per recipe.
	const variables = Object.fromEntries(
		folders.flatMap((folder, i) => [
			[`e${i}`, `${DATA_REF}:${recipePath(folder, 'recipe.json')}`],
			[`p${i}`, `${DATA_REF}:${recipePath(folder, PAGE_FILE)}`],
			[`t${i}`, `${DATA_REF}:${recipePath(folder, TEXT_FILE)}`]
		])
	);
	const params = folders.map((_, i) => `$e${i}: String!, $p${i}: String!, $t${i}: String!`).join(', ');
	const fields = folders
		.map(
			(_, i) =>
				['r:e', 'p:p', 't:t']
					.map((pair) => pair.split(':'))
					.map(([alias, name]) => `${alias}${i}: object(expression: $${name}${i}) { ... on Blob { text } }`)
					.join(' ')
		)
		.join(' ');
	const response = await github<{
		data?: { repository: Record<string, { text: string } | null> };
		errors?: { message: string }[];
	}>(token, '/graphql', 'POST', {
		query: `query (${params}) { repository(owner: "${OWNER}", name: "${REPO}") { ${fields} } }`,
		variables
	});
	if (!response.data || response.errors) {
		throw new Error(response.errors?.[0]?.message ?? 'Could not load recipes');
	}
	const { repository } = response.data;
	return folders.flatMap((folder, i) => {
		const blob = repository[`r${i}`];
		if (!blob) return [];
		const page = repository[`p${i}`];
		return [
			{
				...parseRecipe(folder, blob.text),
				hasPage: !!page,
				searchText: page ? searchText(JSON.parse(page.text), repository[`t${i}`]?.text) : undefined
			}
		];
	});
}

export function freeFolderName(recipeName: string, taken: string[]): string {
	const base =
		recipeName
			.normalize('NFC')
			.replace(/[/\\\p{Cc}]/gu, '-')
			.replace(/^[.\s]+|\s+$/g, '') || 'recipe';
	const used = new Set(taken.map((name) => name.toLowerCase()));
	let candidate = base;
	for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${base} ${i}`;
	return candidate;
}

export function pdfName(file: { name: string }): string {
	const name = file.name.replace(/[/\\\p{Cc}]/gu, '-');
	return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}

export function recipePath(folder: string, file: string): string {
	return `${RECIPES_ROOT}/${folder}/${file}`;
}

export function recipeJson(folder: string, data: RecipeData): Change {
	const { name, tags, categories, carbs, kitchens, pdf, image, url } = data;
	const favorite = data.favorite || undefined;
	const content = JSON.stringify({ name, tags, categories, carbs, kitchens, pdf, image, url, favorite }, null, 2) + '\n';
	return { path: recipePath(folder, 'recipe.json'), content };
}

function contentsUrl(path: string, ref: string): string {
	const encoded = path.split('/').map(encodeURIComponent).join('/');
	return `${repoPath}/contents/${encoded}?ref=${encodeURIComponent(ref)}`;
}

export function listDirectory(token: string, path: string, ref: string): Promise<DirectoryEntry[]> {
	return github(token, contentsUrl(path, ref));
}

function listRecipe(token: string, id: string, ref: string): Promise<DirectoryEntry[]> {
	return listDirectory(token, `${RECIPES_ROOT}/${id}`, ref);
}

/** A text file at a commit or branch. */
export async function readText(token: string, path: string, ref: string): Promise<string> {
	const file = await github<{ content: string }>(token, contentsUrl(path, ref));
	const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), (c) => c.charCodeAt(0));
	return new TextDecoder().decode(bytes);
}

export async function readRecipe(token: string, id: string, ref: string): Promise<Recipe> {
	return parseRecipe(id, await readText(token, recipePath(id, 'recipe.json'), ref));
}

async function toBase64(content: Blob | string): Promise<string> {
	const bytes = new Uint8Array(await new Blob([content]).arrayBuffer());
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}

/** Asks GitHub to run a workflow; false if that failed. */
export async function dispatch(token: string, event: string, payload?: object): Promise<boolean> {
	try {
		await github(token, `${repoPath}/dispatches`, 'POST', { event_type: event, client_payload: payload });
		return true;
	} catch (error) {
		console.error(error);
		return false;
	}
}

/**
 * Writes all changes as a single commit on the data branch, so a save either happens completely or
 * not at all. If someone else committed in the meantime, the changes are rebuilt on top of theirs.
 */
export async function commit(
	token: string,
	message: string,
	buildChanges: (head: string) => Promise<Change[]>,
	/** False for changes the public site does not show. */
	rebuild = true
): Promise<SaveResult> {
	const post = <T>(path: string, body: unknown) =>
		github<T>(token, `${repoPath}${path}`, 'POST', body);

	for (let attempt = 1; ; attempt++) {
		const ref = await github<{ object: { sha: string } }>(
			token,
			`${repoPath}/git/ref/heads/${DATA_REF}`
		);
		const head = ref.object.sha;
		const parent = await github<{ tree: { sha: string } }>(
			token,
			`${repoPath}/git/commits/${head}`
		);

		const tree: { path: string; mode: '100644'; type: 'blob'; sha: string | null }[] = [];
		for (const change of await buildChanges(head)) {
			let sha: string | null = null;
			if ('sha' in change) {
				sha = change.sha;
			} else if (change.content !== null) {
				const blob = await post<{ sha: string }>('/git/blobs', {
					content: await toBase64(change.content),
					encoding: 'base64'
				});
				sha = blob.sha;
			}
			tree.push({ path: change.path, mode: '100644', type: 'blob', sha });
		}

		const newTree = await post<{ sha: string }>('/git/trees', {
			base_tree: parent.tree.sha,
			tree
		});
		const newCommit = await post<{ sha: string }>('/git/commits', {
			message,
			tree: newTree.sha,
			parents: [head]
		});

		try {
			await github(token, `${repoPath}/git/refs/heads/${DATA_REF}`, 'PATCH', {
				sha: newCommit.sha
			});
			break;
		} catch (error) {
			const headMoved = error instanceof GitHubError && error.status === 422;
			if (!headMoved || attempt === 3) throw error;
		}
	}

	// A push to the data branch does not run workflows from master, so ask for the rebuild explicitly.
	return { rebuildTriggered: !rebuild || (await dispatch(token, 'data-updated')) };
}
