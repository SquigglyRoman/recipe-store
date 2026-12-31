import { DATA_REF, DRAFTS_ROOT, OWNER, RECIPES_ROOT, REPO } from './config';

export function fileUrl(recipeId: string, file: string): string {
	return rawUrl(RECIPES_ROOT, recipeId, file);
}

export function draftFileUrl(draftId: string, file: string): string {
	return rawUrl(DRAFTS_ROOT, draftId, file);
}

function rawUrl(...parts: string[]): string {
	const path = parts.map(encodeURIComponent).join('/');
	return `https://raw.githubusercontent.com/${OWNER}/${REPO}/${DATA_REF}/${path}`;
}
