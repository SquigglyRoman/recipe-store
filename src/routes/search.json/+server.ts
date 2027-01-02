import { readSearchTexts } from '../../lib/server/readIndex';

export const prerender = true;

/** Loaded once someone searches, so that the list itself stays small. */
export async function GET() {
	return Response.json(await readSearchTexts(process.env.RECIPES_DIR || 'data/recipes'));
}
