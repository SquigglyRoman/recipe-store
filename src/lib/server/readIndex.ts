import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseRecipe, type Recipe } from '../models';
import { searchText } from '../searchText';

export async function readIndex(recipesDir: string): Promise<Recipe[]> {
	const entries = await readdir(recipesDir, { withFileTypes: true });
	const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
	return Promise.all(
		folders.sort().map(async (id) => {
			const json = await readFile(join(recipesDir, id, 'recipe.json'), 'utf8');
			const hasPage = await access(join(recipesDir, id, 'page.json')).then(
				() => true,
				() => false
			);
			return { ...parseRecipe(id, json), hasPage };
		})
	);
}

/** The text of every recipe with a page, by id. */
export async function readSearchTexts(recipesDir: string): Promise<Record<string, string>> {
	const recipes = (await readIndex(recipesDir)).filter((recipe) => recipe.hasPage);
	const texts = recipes.map(async ({ id }) => {
		const read = (file: string) => readFile(join(recipesDir, id, file), 'utf8');
		const typed = await read('text.txt').catch(() => '');
		return [id, searchText(JSON.parse(await read('page.json')), typed)];
	});
	return Object.fromEntries(await Promise.all(texts));
}
