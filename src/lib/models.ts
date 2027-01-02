export const CATEGORIES = ['breakfast', 'lunch', 'dinner', 'dessert'] as const;
export type Category = (typeof CATEGORIES)[number];

/** What a dish is built on or served with; flour in cakes does not count. */
export const CARBS = ['Kartoffeln', 'Süßkartoffeln', 'Reis', 'Nudeln', 'Brot', 'Teig', 'Getreide'] as const;
export type Carb = (typeof CARBS)[number];

export const KITCHENS = [
	'Amerikanisch', 'Arabisch', 'Asiatisch', 'Balkan', 'Burmesisch', 'Chinesisch', 'Deutsch', 'Französisch',
	'Indisch', 'Irisch', 'Italienisch', 'Japanisch', 'Koreanisch', 'Mexikanisch', 'Polnisch', 'Russisch',
	'Schwedisch', 'Spanisch', 'Thailändisch', 'Türkisch', 'Ukrainisch', 'Vietnamesisch'
] as const;
export type Kitchen = (typeof KITCHENS)[number];

/** Kitchens that "Asiatisch" includes. */
const ASIAN: readonly string[] = ['Burmesisch', 'Chinesisch', 'Japanisch', 'Koreanisch', 'Thailändisch', 'Vietnamesisch'];

/** The kitchens a recipe is found under: its own, and the ones those are part of. */
export function allKitchens(kitchens: readonly string[]): string[] {
	return kitchens.some((kitchen) => ASIAN.includes(kitchen)) ? [...new Set([...kitchens, 'Asiatisch'])] : [...kitchens];
}

/** Tags that say the same as a carb or kitchen in other words. */
const SPELLINGS: Record<string, string> = {
	Kartoffel: 'Kartoffeln',
	Süßkartoffel: 'Süßkartoffeln',
	Asia: 'Asiatisch',
	Japan: 'Japanisch',
	Thai: 'Thailändisch',
	Thailand: 'Thailändisch',
	Türkei: 'Türkisch'
};

export const meaningOf = (tag: string) => SPELLINGS[tag] ?? tag;

/** The tags that don't repeat a carb or kitchen. Used for recipes with a page. */
export function dropRepeatedTags(tags: string[], carbs: readonly string[], kitchens: readonly string[]): string[] {
	const said = new Set([...carbs, ...allKitchens(kitchens)]);
	return tags.filter((tag) => !said.has(meaningOf(tag)));
}

/** Contents of `recipes/<id>/recipe.json` on the data branch. File names are relative to that folder. */
export interface RecipeData {
	name: string;
	tags: string[];
	/** Meals the recipe suits; at least one. */
	categories: Category[];
	carbs: Carb[];
	kitchens: Kitchen[];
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
	/** The page's text for search, only set when read live from the data branch. Not stored. */
	searchText?: string;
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
		carbs: cleanCarbs(data.carbs ?? []),
		kitchens: cleanKitchens(data.kitchens ?? []),
		id
	};
}

/** Drops unknown values and duplicates, and puts the rest in the order of the day. */
export function cleanCategories(categories: readonly string[]): Category[] {
	return CATEGORIES.filter((category) => categories.includes(category));
}

export function cleanCarbs(carbs: readonly string[]): Carb[] {
	return CARBS.filter((carb) => carbs.includes(carb));
}

export function cleanKitchens(kitchens: readonly string[]): Kitchen[] {
	return KITCHENS.filter((kitchen) => kitchens.includes(kitchen));
}

export function cleanTags(tags: string[]): string[] {
	return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
}
