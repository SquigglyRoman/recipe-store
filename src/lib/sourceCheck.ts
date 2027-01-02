// Checks that a reading changed nothing in the steps but fixing typos and adding amounts. Used by
// scripts/read-recipe.ts.
import { parseSegments } from './amounts.ts';
import type { Flag, RecipePage } from './recipePage.ts';

/** With a smaller share of the steps' words in the source's text, that text is incomplete. */
const MIN_KNOWN = 0.75;

/** Words only: digits and punctuation differ too much between a PDF's text and its markup. */
function words(text: string): string[] {
	return text
		.normalize('NFKC')
		// Words that were split at the end of a line.
		.replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, '$1$2')
		.toLowerCase()
		// U+FFFD is what a PDF's text has for a ligature it cannot name, such as "ff".
		.match(/[\p{L}\uFFFD]*\p{L}[\p{L}\uFFFD]*/gu) ?? [];
}

/** Whether two words are at most `limit` letters apart (edit distance). */
function close(a: string, b: string, limit: number): boolean {
	if (Math.abs(a.length - b.length) > limit) return false;
	let row = Array.from({ length: b.length + 1 }, (_, j) => j);
	for (let i = 1; i <= a.length; i++) {
		const next = [i];
		for (let j = 1; j <= b.length; j++) {
			next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		row = next;
	}
	return row[b.length] <= limit;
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
	const triples = new Set(sourceWords.slice(2).map((word, i) => `${sourceWords[i]} ${sourceWords[i + 1]} ${word}`));

	// A word the source does not have may be a fixed typo: it counts as the source's word.
	const vocabulary = new Set(sourceWords);
	const unreadable = [...vocabulary]
		.filter((word) => word.includes('\uFFFD'))
		.map((word) => ({ word, pattern: new RegExp(`^${word.replaceAll('\uFFFD', '\\p{L}{1,3}')}$`, 'u') }));
	const asInSource = (word: string) => {
		if (vocabulary.has(word)) return word;
		const ligature = unreadable.find(({ pattern }) => pattern.test(word));
		if (ligature) return ligature.word;
		if (word.length < 4) return word;
		return sourceWords.find((other) => close(word, other, word.length < 6 ? 1 : 2)) ?? word;
	};

	// Scans and some printouts store no text, or leave out the ingredients and steps. Most of the
	// steps' words are then missing. There is nothing to compare with, which is not something the user
	// could act on, so nothing is flagged.
	const stepWords = page.steps.flatMap((step) => step.text.flatMap((paragraph) => words(sourceParts(paragraph).join(' '))));
	const known = stepWords.filter((word) => vocabulary.has(word) || unreadable.some(({ pattern }) => pattern.test(word)));
	if (known.length < stepWords.length * MIN_KNOWN) return [];

	return page.steps.flatMap((step) =>
		step.text.flatMap((paragraph) => {
			let total = 0;
			let missing = 0;
			for (const part of sourceParts(paragraph)) {
				const own = words(part).map(asInSource);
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
