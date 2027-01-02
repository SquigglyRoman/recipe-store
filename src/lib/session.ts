import { resolve } from '$app/paths';
import { canEdit } from './github';
import type { Recipe } from './models';
import { clearToken, storedToken } from './token';

/** The stored token if it still allows editing. */
export async function editorToken(): Promise<string | null> {
	const stored = storedToken();
	if (!stored) return null;
	if (await canEdit(stored)) return stored;
	clearToken();
	return null;
}

/** The page texts built into the site, by recipe id. */
export async function publishedTexts(): Promise<Record<string, string>> {
	const response = await fetch(resolve('/search.json'), { cache: 'no-cache' });
	if (!response.ok) throw new Error(`Loading the texts failed with ${response.status}`);
	return response.json();
}

/** The list built into the site, which lags a few minutes behind the latest saves. */
export async function publishedRecipes(): Promise<Recipe[]> {
	const response = await fetch(resolve('/recipes.json'), { cache: 'no-cache' });
	if (!response.ok) throw new Error(`Loading the list failed with ${response.status}`);
	return response.json();
}
