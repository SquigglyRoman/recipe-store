// Checks that a reading changed nothing in the steps but adding amounts. Used by
// scripts/read-recipe.ts.
import { parseSegments } from './amounts.ts';
import type { Flag, RecipePage } from './recipePage.ts';

/** Words only: digits and punctuation differ too much between a PDF's text and its markup. */
function words(text: string): string[] {
	return text
		.normalize('NFKC')
		// Words that were split at the end of a line.
		.replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, '$1$2')
		.toLowerCase()
		.match(/\p{L}+/gu) ?? [];
}

/** A paragraph without its added amounts, cut where stated amounts stand. */
export function sourceParts(paragraph: string): string[] {
	const parts = [''];
	for (const segment of parseSegments(paragraph)) {
		if (typeof segment === 'string') parts[parts.length - 1] += segment;
		else if (segment.kind !== 'added') parts.push('');
	}
	return parts;
}

export function checkSteps(page: RecipePage, source: string): Flag[] {
	const sourceWords = words(source);
	// Scanned PDFs have next to no text to compare with.
	if (sourceWords.length < 50) {
		return [{ message: 'The source has no readable text, so the steps could not be checked automatically.' }];
	}
	const triples = new Set(sourceWords.slice(2).map((word, i) => `${sourceWords[i]} ${sourceWords[i + 1]} ${word}`));

	return page.steps.flatMap((step) =>
		step.text.flatMap((paragraph) => {
			let total = 0;
			let missing = 0;
			for (const part of sourceParts(paragraph)) {
				const own = words(part);
				for (let i = 2; i < own.length; i++) {
					total++;
					if (!triples.has(`${own[i - 2]} ${own[i - 1]} ${own[i]}`)) missing++;
				}
			}
			// A page break alone can break two groups of three words.
			return missing > 2 && missing / total > 0.15
				? [{ message: 'This step differs from the text of the source.', quote: paragraph }]
				: [];
		})
	);
}
