import { describe, expect, it } from 'vitest';
import { countMeals, matches, popularTags, servesAs } from './filter';

describe('matches', () => {
	const gnocchi = { name: 'Gnocchi', tags: ['Vegan', 'Kartoffeln'] };

	it.each<[string, string[], boolean]>([
		['', [], true],
		['gnoc', [], true],
		['Gnoc', ['Vegan'], true],
		['gnoc kartof', [], true],
		['gnoc  ', [], true],
		['gnoc fleisch', [], false],
		['', ['Veg'], false],
		['gnoc', ['Fleisch'], false],
		['', ['Vegan', 'Fleisch'], false]
	])('query %j with tags %j', (query, tags, expected) => {
		expect(matches(gnocchi, query, tags)).toBe(expected);
	});
});

describe('popularTags', () => {
	it('orders by frequency, then alphabetically, and limits the count', () => {
		const recipes = [
			{ name: 'a', tags: ['z', 'b', 'a'] },
			{ name: 'b', tags: ['z'] }
		];
		expect(popularTags(recipes, 2)).toEqual(['z', 'a']);
	});
});

describe('meals', () => {
	const recipes = [{ categories: ['lunch' as const, 'dinner' as const] }, { categories: [] }];

	it('filters by the selected meal', () => {
		expect(recipes.map((recipe) => servesAs(recipe, 'dinner'))).toEqual([true, false]);
		expect(recipes.map((recipe) => servesAs(recipe))).toEqual([true, true]);
	});

	it('counts recipes per meal', () => {
		expect(countMeals(recipes)).toEqual({ all: 2, breakfast: 0, lunch: 1, dinner: 1, dessert: 0 });
	});
});
