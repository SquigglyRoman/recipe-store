import { DATA_REF, OWNER, RECIPES_ROOT, REPO } from './config';

export function fileUrl(recipeId: string, file: string): string {
	const path = [RECIPES_ROOT, recipeId, file].map(encodeURIComponent).join('/');
	return `https://raw.githubusercontent.com/${OWNER}/${REPO}/${DATA_REF}/${path}`;
}
