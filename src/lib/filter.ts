import { CATEGORIES, type Category, type RecipeData } from './models';

type Searchable = Pick<RecipeData, 'name' | 'tags'>;

/** Every search word must partially match the name or a tag; every selected tag must match exactly. */
export function matches(recipe: Searchable, query: string, selectedTags: string[]): boolean {
	const haystack = [recipe.name, ...recipe.tags].map((text) => text.toLowerCase());
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return (
		words.every((word) => haystack.some((text) => text.includes(word))) &&
		selectedTags.every((tag) => recipe.tags.includes(tag))
	);
}

export function popularTags(recipes: Searchable[], limit = 8): string[] {
	const counts = new Map<string, number>();
	for (const tag of recipes.flatMap((recipe) => recipe.tags)) {
		counts.set(tag, (counts.get(tag) ?? 0) + 1);
	}
	return [...counts.keys()]
		.sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b))
		.slice(0, limit);
}

/** No meal selected means every recipe. */
export function servesAs(recipe: Pick<RecipeData, 'categories'>, meal?: Category): boolean {
	return !meal || recipe.categories.includes(meal);
}

export function countMeals(
	recipes: Pick<RecipeData, 'categories'>[]
): Record<Category | 'all', number> {
	const count = (meal?: Category) => recipes.filter((recipe) => servesAs(recipe, meal)).length;
	const perMeal = Object.fromEntries(CATEGORIES.map((meal) => [meal, count(meal)]));
	return { all: recipes.length, ...(perMeal as Record<Category, number>) };
}
