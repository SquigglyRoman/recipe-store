// The page editor's view of a recipe page: paragraphs and facts as plain text in text fields.
import type { Carb, Category, Kitchen } from './models';
import { cleanPage, type Language, type RecipePage } from './recipePage';

export interface PageForm {
	name: string;
	tags: string;
	categories: Category[];
	carbs: Carb[];
	kitchens: Kitchen[];
	language: Language;
	yieldAmount: string;
	yieldMax: string;
	yieldUnit: string;
	/** One fact per line. */
	meta: string;
	groups: { title: string; items: string[] }[];
	/** Paragraphs are separated by empty lines. */
	steps: { title: string; text: string }[];
	/** Notes are separated by empty lines. */
	notes: string;
}

const paragraphs = (text: string) => text.split(/\n\s*\n/).map((part) => part.replace(/\s*\n\s*/g, ' '));
const number = (text: string) => Number(text.trim().replace(',', '.')) || 0;

type Details = { name: string; tags: string[]; categories: Category[]; carbs: Carb[]; kitchens: Kitchen[] };

export function toForm(page: RecipePage, details: Details): PageForm {
	return {
		name: details.name,
		tags: details.tags.join(', '),
		categories: [...details.categories],
		carbs: [...details.carbs],
		kitchens: [...details.kitchens],
		language: page.language,
		yieldAmount: page.yield ? String(page.yield.amount) : '',
		yieldMax: page.yield?.max ? String(page.yield.max) : '',
		yieldUnit: page.yield?.unit ?? 'servings',
		meta: (page.meta ?? []).join('\n'),
		groups: page.ingredients.map((group) => ({ title: group.title ?? '', items: [...group.items] })),
		steps: page.steps.map((step) => ({ title: step.title, text: step.text.join('\n\n') })),
		notes: (page.notes ?? []).join('\n\n')
	};
}

export function toPage(form: PageForm): RecipePage {
	const amount = number(form.yieldAmount);
	return cleanPage({
		version: 1,
		language: form.language,
		yield: amount > 0 ? { amount, max: number(form.yieldMax) || undefined, unit: form.yieldUnit } : undefined,
		meta: form.meta.split('\n'),
		ingredients: form.groups,
		steps: form.steps.map((step) => ({ title: step.title, text: paragraphs(step.text) })),
		notes: paragraphs(form.notes)
	});
}
