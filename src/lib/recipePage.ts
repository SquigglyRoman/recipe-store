// The data format of generated recipe pages. Also used by scripts/read-recipe.ts, which Node runs
// directly, so this file only imports with explicit `.ts` extensions.
import { parseSegments } from './amounts.ts';

export const LANGUAGES = ['de', 'en', 'ru'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Contents of `recipes/<id>/page.json`. Amounts are marked inside the strings, see amounts.ts. */
export interface RecipePage {
	version: 1;
	language: Language;
	/** Left out when the source states nothing usable. `max` is for ranges ("20–25 Stück"). */
	yield?: { amount: number; max?: number; unit: string };
	/** Short facts from the source, such as times or the author. */
	meta?: string[];
	ingredients: { title?: string; items: string[] }[];
	/** `text` holds one string per paragraph. */
	steps: { title: string; text: string[] }[];
	/** Tips and notes from the source that are not part of a step. */
	notes?: string[];
}

/** Something to check before saving: inferred by Claude, or broken in the source. */
export interface Flag {
	message: string;
	/** The line or paragraph concerned, or a part of it. */
	quote?: string;
}

/** What a reading produces: `drafts/<id>/page.draft.json`. */
export interface Draft {
	name: string;
	tags: string[];
	categories: string[];
	/** Missing in drafts read before these existed. */
	carbs?: string[];
	kitchens?: string[];
	page: RecipePage;
	flags: Flag[];
	/** Pictures found in the source, as file names in the draft's folder. */
	images: string[];
	image?: string;
}

/** `drafts/<id>/job.json`, written by the app and updated by the Action. */
export interface Job {
	kind: 'pdf' | 'url';
	/** The link, or the name of the uploaded file. */
	source: string;
	/** Set when an existing recipe is read (again). */
	recipe?: string;
	/** What the user asked the reading to do in addition. */
	instructions?: string;
	created: string;
	status: 'reading' | 'ready' | 'failed';
	error?: string;
}

/** What is wrong with a page, or an empty list. */
export function pageProblems(value: unknown): string[] {
	const problems: string[] = [];
	const page = value as Partial<RecipePage> | null;
	if (!page || typeof page !== 'object') return ['page is not an object'];
	if (page.version !== 1) problems.push('page.version must be 1');
	if (!LANGUAGES.includes(page.language as Language)) problems.push('page.language must be de, en or ru');

	const isText = (text: unknown): text is string => typeof text === 'string' && text.trim() !== '';
	const isTextList = (list: unknown) => Array.isArray(list) && list.every(isText);

	const amount = page.yield;
	if (amount !== undefined) {
		const valid =
			typeof amount?.amount === 'number' &&
			amount.amount > 0 &&
			(amount.max === undefined || (typeof amount.max === 'number' && amount.max >= amount.amount)) &&
			isText(amount.unit);
		if (!valid) problems.push('page.yield needs a positive amount and a unit');
	}
	for (const key of ['meta', 'notes'] as const) {
		if (page[key] !== undefined && !isTextList(page[key])) problems.push(`page.${key} must be a list of strings`);
	}
	if (!Array.isArray(page.ingredients) || !page.ingredients.every((group) => isTextList(group?.items))) {
		problems.push('page.ingredients must be a list of { title?, items }');
	}
	if (!Array.isArray(page.steps) || !page.steps.every((step) => typeof step?.title === 'string' && isTextList(step.text))) {
		problems.push('page.steps must be a list of { title, text }');
	}
	if (problems.length) return problems;

	for (const line of pageLines(page as RecipePage)) {
		// Braces that did not parse as an amount are still in the plain text.
		if (parseSegments(line).some((segment) => typeof segment === 'string' && /[{}]/.test(segment))) {
			problems.push(`invalid amount markup in "${line}"`);
		}
	}
	return problems;
}

/** Every string that may hold amounts. */
export function pageLines(page: RecipePage): string[] {
	return [
		...page.ingredients.flatMap((group) => group.items),
		...page.steps.flatMap((step) => step.text),
		...(page.notes ?? [])
	];
}

/** Trims everything and drops what was left empty in the editor. */
export function cleanPage(page: RecipePage): RecipePage {
	const texts = (list: string[] = []) => list.map((text) => text.trim()).filter(Boolean);
	const meta = texts(page.meta);
	const notes = texts(page.notes);
	const amount = page.yield;
	return {
		version: 1,
		language: page.language,
		yield:
			amount && amount.amount > 0 && amount.unit.trim()
				? {
						amount: amount.amount,
						max: amount.max && amount.max > amount.amount ? amount.max : undefined,
						unit: amount.unit.trim()
					}
				: undefined,
		meta: meta.length ? meta : undefined,
		ingredients: page.ingredients
			.map((group) => ({ title: group.title?.trim() || undefined, items: texts(group.items) }))
			.filter((group) => group.items.length),
		steps: page.steps
			.map((step) => ({ title: step.title.trim(), text: texts(step.text) }))
			.filter((step) => step.title || step.text.length),
		notes: notes.length ? notes : undefined
	};
}
