import type { RecipeData } from './models';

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
