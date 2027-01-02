import type { RecipePage } from './recipePage';

/** Everything written on a page and in the hand-typed text, without the amount markup. */
export function searchText(page: RecipePage, typed = ''): string {
	return [
		...(page.meta ?? []),
		...page.ingredients.flatMap((group) => [group.title ?? '', ...group.items]),
		...page.steps.flatMap((step) => [step.title, ...step.text]),
		...(page.notes ?? []),
		typed
	]
		.join('\n')
		.replace(/\{[+=]?\s*([^{}]*)\}/g, '$1');
}
