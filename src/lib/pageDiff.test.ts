import { describe, expect, it } from 'vitest';
import { diffPages, mergePages } from './pageDiff';
import { cleanPage, pageProblems, type RecipePage } from './recipePage';
import { checkSteps } from './sourceCheck';

const page: RecipePage = {
	version: 1,
	language: 'en',
	yield: { amount: 4, unit: 'servings' },
	ingredients: [{ items: ['{150 ml} heavy cream', '{200 g} mushrooms'] }],
	steps: [{ title: 'Brown the mushrooms', text: ['Fry the mushrooms {+200 g} until golden.'] }]
};

describe('pageProblems', () => {
	it('accepts a valid page and names broken markup', () => {
		expect(pageProblems(page)).toEqual([]);
		expect(pageProblems({ ...page, notes: ['{two} eggs'] })).toEqual(['invalid amount markup in "{two} eggs"']);
		expect(pageProblems({ ...page, language: 'fr' })).toHaveLength(1);
	});

	it('drops what was left empty', () => {
		const edited = cleanPage({ ...page, meta: [' '], ingredients: [...page.ingredients, { title: 'x', items: [''] }] });
		expect(edited.meta).toBeUndefined();
		expect(edited.ingredients).toHaveLength(1);
	});
});

describe('comparing a new reading', () => {
	const reading: RecipePage = {
		...page,
		ingredients: [{ items: ['{120 ml} heavy cream', '{200 g} mushrooms'] }],
		steps: [{ title: 'Sear the mushrooms', text: page.steps[0].text }]
	};
	const hunks = diffPages(page, reading);
	const differences = hunks.filter((hunk) => 'yours' in hunk);

	it('finds only the differences', () => {
		expect(differences.map((hunk) => hunk.yours.map((line) => line.text))).toEqual([
			['{150 ml} heavy cream'],
			['Brown the mushrooms']
		]);
	});

	it('keeps yours unless chosen', () => {
		expect(cleanPage(mergePages(hunks, [false, false], 'en'))).toEqual(cleanPage(page));
		expect(cleanPage(mergePages(hunks, [true, true], 'en'))).toEqual(cleanPage(reading));
	});
});

describe('checkSteps', () => {
	const filler = 'Some other words of the source that make it long enough to be compared. '.repeat(5);
	const source = `${filler}\nMeanwhile, combine the soy sauce, hoisin sauce and ⅓ cup water in a large mix-\ning bowl.`;
	const check = (text: string) => checkSteps({ ...page, steps: [{ title: 'a', text: [text] }] }, source);

	it('accepts added amounts', () => {
		expect(
			check('Meanwhile, combine the soy sauce {+128 g}, hoisin sauce {+69 g} and {1/3 cup} water in a large mixing bowl.')
		).toEqual([]);
	});

	it('flags rewritten steps, not unreadable sources', () => {
		expect(check('In a large bowl, water the hoisin and combine some soy meanwhile.')).toHaveLength(1);
		expect(checkSteps(page, '')).toEqual([]);
	});
});
