// Generated recipe pages and their drafts on the data branch. A draft is a folder under `drafts/`
// with `job.json`, what the reading produced, and for a new upload `source.pdf`.
import { DATA_REF, DRAFTS_ROOT, OWNER, RECIPES_ROOT, REPO } from './config';
import { github, GitHubError } from './github';
import {
	cleanCarbs,
	cleanCategories,
	cleanKitchens,
	cleanTags,
	dropRepeatedTags,
	type Carb,
	type Category,
	type Kitchen,
	type Recipe,
	type RecipeData
} from './models';
import { cleanPage, type Draft, type Job, type RecipePage } from './recipePage';
import {
	commit,
	dispatch,
	freeFolderName,
	listDirectory,
	PAGE_FILE,
	pdfName,
	readRecipe,
	readText,
	recipeJson,
	recipePath,
	TEXT_FILE,
	type Change,
	type SaveResult
} from './recipeStore';
import { fileUrl } from './urls';

export interface PendingDraft {
	id: string;
	job: Job;
	/** Once the reading is done. */
	draft?: Draft;
}

export interface PageInput {
	name: string;
	tags: string[];
	categories: Category[];
	carbs: Carb[];
	kitchens: Kitchen[];
	page: RecipePage;
	/** A new upload, the name of a picture in the draft, or null for none. Undefined keeps it. */
	picture?: File | string | null;
}

export type Source = { kind: 'url'; url: string } | { kind: 'pdf'; pdf: File };

const READ_EVENT = 'read-recipe';
const SOURCE_PDF = 'source.pdf';

const draftPath = (id: string, file: string) => `${DRAFTS_ROOT}/${id}/${file}`;
const jobChange = (id: string, job: Job): Change => ({
	path: draftPath(id, 'job.json'),
	content: JSON.stringify(job, null, 2) + '\n'
});

/** Commits the input of a new reading and starts it. */
async function startReading(token: string, job: Omit<Job, 'created' | 'status'>, pdf?: File) {
	const id = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;
	await commit(
		token,
		`Read recipe: ${job.source}`,
		async () => {
			const changes = [jobChange(id, { ...job, created: new Date().toISOString(), status: 'reading' })];
			if (pdf) changes.push({ path: draftPath(id, SOURCE_PDF), content: pdf });
			return changes;
		},
		false
	);
	return { id, started: await dispatch(token, READ_EVENT, { draft: id }) };
}

export function readSource(token: string, source: Source, instructions?: string) {
	return source.kind === 'url'
		? startReading(token, { kind: 'url', source: source.url, instructions })
		: startReading(token, { kind: 'pdf', source: source.pdf.name, instructions }, source.pdf);
}

/** Reads the PDF of an existing recipe (again). Its page stays until the draft is saved. */
export function readAgain(token: string, recipe: Recipe, instructions?: string) {
	return startReading(token, { kind: 'pdf', source: recipe.pdf, recipe: recipe.id, instructions });
}

export async function retryReading(token: string, { id, job }: PendingDraft): Promise<boolean> {
	await commit(
		token,
		`Read recipe again: ${job.source}`,
		async () => [
			jobChange(id, { ...job, created: new Date().toISOString(), status: 'reading', error: undefined })
		],
		false
	);
	return dispatch(token, READ_EVENT, { draft: id });
}

interface Tree {
	entries?: { name: string; object: Tree & { text?: string | null } }[];
}

/** How many drafts there are, from a single listing: much less work than reading them. */
export async function countDrafts(token: string): Promise<number> {
	const entries = await unlessMissing(listDirectory(token, DRAFTS_ROOT, DATA_REF));
	return entries?.filter((entry) => entry.type === 'dir').length ?? 0;
}

/** All drafts, newest first. */
export async function loadDrafts(token: string): Promise<PendingDraft[]> {
	const response = await github<{
		data?: { repository: { object: Tree | null } };
		errors?: { message: string }[];
	}>(token, '/graphql', 'POST', {
		query: `query ($path: String!) { repository(owner: "${OWNER}", name: "${REPO}") { object(expression: $path) {
			... on Tree { entries { name object { ... on Tree { entries { name object { ... on Blob { text } } } } } } }
		} } }`,
		variables: { path: `${DATA_REF}:${DRAFTS_ROOT}` }
	});
	if (!response.data || response.errors) {
		throw new Error(response.errors?.[0]?.message ?? 'Could not load drafts');
	}
	const folders = response.data.repository.object?.entries ?? [];
	return folders
		.flatMap(({ name: id, object }) => {
			const text = (file: string) => object.entries?.find((entry) => entry.name === file)?.object.text;
			const job = text('job.json');
			if (!job) return [];
			const draft = text('page.draft.json');
			return [{ id, job: JSON.parse(job) as Job, draft: draft ? (JSON.parse(draft) as Draft) : undefined }];
		})
		.sort((a, b) => b.job.created.localeCompare(a.job.created));
}

async function draftFiles(token: string, id: string, ref: string) {
	return listDirectory(token, `${DRAFTS_ROOT}/${id}`, ref);
}

const removeDraft = (id: string, files: { name: string }[]): Change[] =>
	files.map((file) => ({ path: draftPath(id, file.name), content: null }));

export async function discardDraft(token: string, id: string): Promise<void> {
	await commit(
		token,
		'Discard draft',
		async (head) => removeDraft(id, await draftFiles(token, id, head)),
		false
	);
}

const pageChange = (id: string, page: RecipePage): Change => ({
	path: recipePath(id, PAGE_FILE),
	content: JSON.stringify(cleanPage(page), null, 2) + '\n'
});

type Kept = Omit<RecipeData, 'name' | 'tags' | 'categories' | 'carbs' | 'kitchens'>;

const recipeData = (current: Kept, input: PageInput) => {
	const carbs = cleanCarbs(input.carbs);
	const kitchens = cleanKitchens(input.kitchens);
	return {
		...current,
		name: input.name.trim(),
		tags: dropRepeatedTags(cleanTags(input.tags), carbs, kitchens),
		categories: cleanCategories(input.categories),
		carbs,
		kitchens
	};
};

/** Saves a reviewed draft as a recipe page, of a new recipe or an existing one. */
export function publishDraft(
	token: string,
	{ id: draftId, job }: PendingDraft,
	input: PageInput
): Promise<SaveResult & { recipeId: string }> {
	let recipeId = job.recipe ?? '';
	return commit(token, `Add recipe page: ${input.name.trim()}`, async (head) => {
		const files = await draftFiles(token, draftId, head);
		const blob = (name: string) => {
			const file = files.find((entry) => entry.name === name);
			if (!file) throw new Error(`The draft has no file "${name}"`);
			return file.sha;
		};
		const changes: Change[] = [];

		let current: Kept;
		if (job.recipe) {
			current = await readRecipe(token, job.recipe, head);
		} else {
			const existing = await listDirectory(token, RECIPES_ROOT, head);
			recipeId = freeFolderName(
				input.name,
				existing.map((entry) => entry.name)
			);
			// A link's PDF is the copy the Action printed of the page.
			const pdf = job.kind === 'pdf' ? pdfName({ name: job.source }) : 'source.pdf';
			current = { pdf, url: job.kind === 'url' ? job.source : undefined };
			changes.push({ path: recipePath(recipeId, pdf), sha: blob(SOURCE_PDF) });
		}

		let image = current.image;
		const { picture } = input;
		if (picture === null) image = undefined;
		// A picture from the source only fills a gap: it never replaces the one the recipe has.
		else if (typeof picture === 'string' && !image) {
			image = `thumbnail-${Date.now()}${picture.slice(picture.lastIndexOf('.'))}`;
			changes.push({ path: recipePath(recipeId, image), sha: blob(picture) });
		} else if (picture instanceof File) {
			image = picture.name;
			changes.push({ path: recipePath(recipeId, image), content: picture });
		}
		if (current.image && current.image !== image) {
			changes.push({ path: recipePath(recipeId, current.image), content: null });
		}

		changes.push(
			recipeJson(recipeId, { ...recipeData(current, input), image }),
			pageChange(recipeId, input.page),
			...removeDraft(draftId, files)
		);
		return changes;
	}).then((result) => ({ ...result, recipeId }));
}

/** Saves edits made on the recipe page. */
export function savePage(token: string, id: string, input: PageInput): Promise<SaveResult> {
	return commit(token, `Edit recipe page: ${input.name.trim()}`, async (head) => {
		const current = await readRecipe(token, id, head);
		const changes: Change[] = [];
		let image = current.image;
		if (input.picture instanceof File) {
			image = input.picture.name;
			changes.push({ path: recipePath(id, image), content: input.picture });
		} else if (input.picture === null) image = undefined;
		if (current.image && current.image !== image) {
			changes.push({ path: recipePath(id, current.image), content: null });
		}
		changes.push(recipeJson(id, { ...recipeData(current, input), image }), pageChange(id, input.page));
		return changes;
	});
}

/** A recipe and its page: live from the data branch for editors, published files for visitors. */
export async function loadRecipePage(
	token: string | null,
	id: string,
	published: () => Promise<Recipe[]>
): Promise<{ recipe: Recipe; page: RecipePage }> {
	if (token) {
		const [recipe, page] = await Promise.all([
			readRecipe(token, id, DATA_REF),
			readText(token, recipePath(id, PAGE_FILE), DATA_REF)
		]);
		return { recipe, page: JSON.parse(page) };
	}
	const [recipes, response] = await Promise.all([
		published(),
		fetch(fileUrl(id, PAGE_FILE), { cache: 'no-cache' })
	]);
	const recipe = recipes.find((other) => other.id === id);
	if (!recipe || !response.ok) throw new Error(`No recipe page for "${id}"`);
	return { recipe, page: await response.json() };
}

const unlessMissing = <T>(request: Promise<T>): Promise<T | undefined> =>
	request.catch((error) => {
		if (error instanceof GitHubError && error.status === 404) return undefined;
		throw error;
	});

/** The recipe a draft belongs to and its page, if it has one; undefined if the recipe was deleted. */
export async function loadDraftRecipe(token: string, id: string) {
	const [recipe, page] = await Promise.all([
		unlessMissing(readRecipe(token, id, DATA_REF)),
		unlessMissing(readText(token, recipePath(id, PAGE_FILE), DATA_REF))
	]);
	return recipe && { recipe, page: page ? (JSON.parse(page) as RecipePage) : undefined };
}

/** The hand-typed text of a recipe, empty if it has none. */
export async function loadText(token: string, id: string): Promise<string> {
	return (await unlessMissing(readText(token, recipePath(id, TEXT_FILE), DATA_REF))) ?? '';
}
