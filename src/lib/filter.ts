import {
	allKitchens,
	CARBS,
	CATEGORIES,
	KITCHENS,
	meaningOf,
	type Carb,
	type Category,
	type Kitchen,
	type RecipeData
} from './models';

type Searchable = Pick<RecipeData, 'name' | 'tags'> & Partial<Pick<RecipeData, 'carbs' | 'kitchens'>>;

/** Ignores case and accents: "susskartoffel" finds "Süßkartoffel". */
export const fold = (text: string) =>
	text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '');

const words = (query: string) => fold(query).split(/\s+/).filter(Boolean);

export interface Filters {
	tags: string[];
	carbs: Carb[];
	kitchens: Kitchen[];
}

/**
 * Every search word must be part of the name, a tag, a carb, a kitchen or the page's text. Every
 * selected tag must match; of the selected carbs, and of the kitchens, one is enough.
 */
export function matches(recipe: Searchable, query: string, filters: Filters, pageText = ''): boolean {
	const carbs: string[] = recipe.carbs ?? [];
	const kitchens = allKitchens(recipe.kitchens ?? []);
	const haystack = [recipe.name, ...recipe.tags, ...carbs, ...kitchens, pageText].map(fold);
	return (
		words(query).every((word) => haystack.some((text) => text.includes(word))) &&
		filters.tags.every((tag) => recipe.tags.includes(tag)) &&
		(!filters.carbs.length || filters.carbs.some((carb) => carbs.includes(carb))) &&
		(!filters.kitchens.length || filters.kitchens.some((kitchen) => kitchens.includes(kitchen)))
	);
}

/** Whether every search word is part of the name, which puts a recipe first. */
export function inName(recipe: Pick<RecipeData, 'name'>, query: string): boolean {
	const name = fold(recipe.name);
	return words(query).every((word) => name.includes(word));
}

export type Suggestion = { count: number } & (
	| { kind: 'carb'; value: Carb }
	| { kind: 'kitchen'; value: Kitchen }
	| { kind: 'meal'; value: Category }
	| { kind: 'tag'; value: string }
);

/** Filters offered for the word being typed, the last one of the query. */
export function suggestions(
	recipes: Pick<RecipeData, 'tags' | 'carbs' | 'kitchens' | 'categories'>[],
	query: string,
	selected: Filters & { view?: View },
	limit = 5
): Suggestion[] {
	const word = /\s$/.test(query) ? '' : (words(query).at(-1) ?? '');
	if (word.length < 2) return [];
	const fits = (value: string) => fold(value).includes(word);
	const count = (has: (recipe: (typeof recipes)[number]) => boolean) => recipes.filter(has).length;
	const repeated = new Set<string>([...CARBS, ...KITCHENS]);
	const tags = [...new Set(recipes.flatMap((recipe) => recipe.tags))];

	const found: Suggestion[] = [
		...CARBS.filter((value) => fits(value) && !selected.carbs.includes(value)).map((value) => ({
			kind: 'carb' as const,
			value,
			count: count((recipe) => recipe.carbs.includes(value))
		})),
		...KITCHENS.filter((value) => fits(value) && !selected.kitchens.includes(value)).map((value) => ({
			kind: 'kitchen' as const,
			value,
			count: count((recipe) => allKitchens(recipe.kitchens).includes(value))
		})),
		...CATEGORIES.filter((value) => fits(value) && selected.view !== value).map((value) => ({
			kind: 'meal' as const,
			value,
			count: count((recipe) => recipe.categories.includes(value))
		})),
		...tags
			.filter((tag) => fits(tag) && !repeated.has(meaningOf(tag)) && !selected.tags.includes(tag))
			.map((value) => ({ kind: 'tag' as const, value, count: count((recipe) => recipe.tags.includes(value)) }))
			.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
			.slice(0, limit)
	];
	return found.filter((suggestion) => suggestion.count);
}

/** The query without the word a suggestion was picked for. */
export const withoutLastWord = (query: string) => query.replace(/\S+$/, '');

export function popularTags(recipes: Searchable[], limit = 8): string[] {
	const counts = new Map<string, number>();
	for (const tag of recipes.flatMap((recipe) => recipe.tags)) {
		counts.set(tag, (counts.get(tag) ?? 0) + 1);
	}
	return [...counts.keys()]
		.sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b))
		.slice(0, limit);
}

/** A tab of the bottom bar: a meal, or the favorites. */
export type View = Category | 'favorites';

type Viewable = Pick<RecipeData, 'categories' | 'favorite'>;

/** No view selected means every recipe. */
export function isInView(recipe: Viewable, view?: View): boolean {
	if (!view) return true;
	return view === 'favorites' ? !!recipe.favorite : recipe.categories.includes(view);
}

export function countViews(recipes: Viewable[]): Record<View | 'all', number> {
	const count = (view?: View) => recipes.filter((recipe) => isInView(recipe, view)).length;
	const perMeal = Object.fromEntries(CATEGORIES.map((meal) => [meal, count(meal)]));
	return {
		all: recipes.length,
		favorites: count('favorites'),
		...(perMeal as Record<Category, number>)
	};
}
