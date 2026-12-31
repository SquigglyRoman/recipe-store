/** Contents of `recipes/<id>/recipe.json` on the data branch. File names are relative to that folder. */
export interface RecipeData {
	name: string;
	tags: string[];
	pdf: string;
	image?: string;
	url?: string;
}

export interface Recipe extends RecipeData {
	/** Folder name. Fixed at creation; renaming a recipe only changes `name`. */
	id: string;
}

export function parseRecipe(id: string, json: string): Recipe {
	const data = JSON.parse(json) as RecipeData;
	if (typeof data.name !== 'string' || !Array.isArray(data.tags) || typeof data.pdf !== 'string') {
		throw new Error(`Invalid recipe.json in "${id}"`);
	}
	return { ...data, tags: cleanTags(data.tags), id };
}

export function cleanTags(tags: string[]): string[] {
	return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
}
