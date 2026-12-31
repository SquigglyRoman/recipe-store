import { readIndex } from '../../lib/server/readIndex';

export const prerender = true;

/** The recipe list, generated at build time from a checkout of the data branch. */
export async function GET() {
	return Response.json(await readIndex(process.env.RECIPES_DIR || 'data/recipes'));
}
