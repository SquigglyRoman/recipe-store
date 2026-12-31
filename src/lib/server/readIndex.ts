import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseRecipe, type Recipe } from '../models';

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
