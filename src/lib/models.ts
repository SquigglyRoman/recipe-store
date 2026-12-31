export const CATEGORIES = ['breakfast', 'lunch', 'dinner', 'dessert'] as const;
export type Category = (typeof CATEGORIES)[number];

/** Contents of `recipes/<id>/recipe.json` on the data branch. File names are relative to that folder. */
export interface RecipeData {
	name: string;
	tags: string[];
	/** Meals the recipe suits; at least one. */
	categories: Category[];
	pdf: string;
	image?: string;
	url?: string;
	/** Shared by everyone; left out when not a favorite. */
	favorite?: boolean;
}

export interface Recipe extends RecipeData {
	/** Folder name. Fixed at creation; renaming a recipe only changes `name`. */
	id: string;
	/** Whether there is a `page.json` next to `recipe.json`. Not stored. */
	hasPage?: boolean;
}

export function parseRecipe(id: string, json: string): Recipe {
	const data = JSON.parse(json) as RecipeData;
	if (typeof data.name !== 'string' || !Array.isArray(data.tags) || typeof data.pdf !== 'string') {
		throw new Error(`Invalid recipe.json in "${id}"`);
	}
	return {
		...data,
		tags: cleanTags(data.tags),
		// Tolerated when missing, so that code and data can be deployed one after the other.
		categories: cleanCategories(data.categories ?? []),
		id
	};
}

/** Drops unknown values and duplicates, and puts the rest in the order of the day. */
export function cleanCategories(categories: readonly string[]): Category[] {
	return CATEGORIES.filter((category) => categories.includes(category));
}

export function cleanTags(tags: string[]): string[] {
	return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
}
