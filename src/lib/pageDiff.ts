// Compares the saved page with a new reading of the same source, so that the user can choose line by
// line. Nothing is taken over unless chosen.
import type { RecipePage } from './recipePage';

type Line =
	| { kind: 'yield'; text: string }
	| { kind: 'meta' | 'item' | 'para' | 'note'; text: string }
	| { kind: 'group' | 'step'; text: string };

export const KIND_LABELS: Record<Line['kind'], string> = {
	yield: 'Yield',
	meta: 'Fact',
	group: 'Ingredient group',
	item: 'Ingredient',
	step: 'Step title',
	para: 'Step text',
	note: 'Note'
};

/** A stretch that is the same in both, or one where they differ. */
export type Hunk = { same: Line[] } | { yours: Line[]; theirs: Line[] };

function flatten(page: RecipePage): Line[] {
	const amount = page.yield;
	return [
		...(amount ? [{ kind: 'yield' as const, text: `${amount.amount}|${amount.max ?? ''}|${amount.unit}` }] : []),
		...(page.meta ?? []).map((text) => ({ kind: 'meta' as const, text })),
		...page.ingredients.flatMap((group) => [
			{ kind: 'group' as const, text: group.title ?? '' },
			...group.items.map((text) => ({ kind: 'item' as const, text }))
		]),
		...page.steps.flatMap((step) => [
			{ kind: 'step' as const, text: step.title },
			...step.text.map((text) => ({ kind: 'para' as const, text }))
		]),
		...(page.notes ?? []).map((text) => ({ kind: 'note' as const, text }))
	];
}

function unflatten(lines: Line[], language: RecipePage['language']): RecipePage {
	const page: RecipePage = { version: 1, language, ingredients: [], steps: [] };
	for (const { kind, text } of lines) {
		if (kind === 'yield') {
			const [amount, max, unit] = text.split('|');
			page.yield = { amount: Number(amount), max: max ? Number(max) : undefined, unit };
		} else if (kind === 'meta') (page.meta ??= []).push(text);
		else if (kind === 'note') (page.notes ??= []).push(text);
		else if (kind === 'group') page.ingredients.push({ title: text || undefined, items: [] });
		else if (kind === 'step') page.steps.push({ title: text, text: [] });
		else if (kind === 'item') {
			if (!page.ingredients.length) page.ingredients.push({ items: [] });
			page.ingredients.at(-1)!.items.push(text);
		} else {
			if (!page.steps.length) page.steps.push({ title: '', text: [] });
			page.steps.at(-1)!.text.push(text);
		}
	}
	page.ingredients = page.ingredients.filter((group) => group.items.length);
	return page;
}

/** Lines in common are found as the longest common subsequence. */
export function diffPages(yours: RecipePage, theirs: RecipePage): Hunk[] {
	const a = flatten(yours);
	const b = flatten(theirs);
	const equal = (i: number, j: number) => a[i].kind === b[j].kind && a[i].text === b[j].text;
	const length = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			length[i][j] = equal(i, j) ? length[i + 1][j + 1] + 1 : Math.max(length[i + 1][j], length[i][j + 1]);
		}
	}

	const hunks: Hunk[] = [];
	const differing = () => {
		const last = hunks.at(-1);
		if (last && 'yours' in last) return last;
		const hunk = { yours: [] as Line[], theirs: [] as Line[] };
		hunks.push(hunk);
		return hunk;
	};
	for (let i = 0, j = 0; i < a.length || j < b.length; ) {
		if (i < a.length && j < b.length && equal(i, j)) {
			const last = hunks.at(-1);
			if (last && 'same' in last) last.same.push(a[i]);
			else hunks.push({ same: [a[i]] });
			i++;
			j++;
		} else if (j >= b.length || (i < a.length && length[i + 1][j] >= length[i][j + 1])) {
			differing().yours.push(a[i++]);
		} else {
			differing().theirs.push(b[j++]);
		}
	}
	return hunks;
}

/** `takeTheirs` holds, for each differing hunk in order, whether to use the new reading. */
export function mergePages(hunks: Hunk[], takeTheirs: boolean[], language: RecipePage['language']): RecipePage {
	let difference = 0;
	const lines = hunks.flatMap((hunk) =>
		'same' in hunk ? hunk.same : takeTheirs[difference++] ? hunk.theirs : hunk.yours
	);
	return unflatten(lines, language);
}
