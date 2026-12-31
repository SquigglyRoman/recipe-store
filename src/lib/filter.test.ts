import { describe, expect, it } from 'vitest';
import { countViews, isInView, matches, popularTags } from './filter';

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

describe('views', () => {
	const recipes = [
		{ categories: ['lunch' as const, 'dinner' as const] },
		{ categories: [], favorite: true }
	];

	it('filters by the selected meal or the favorites', () => {
		expect(recipes.map((recipe) => isInView(recipe, 'dinner'))).toEqual([true, false]);
		expect(recipes.map((recipe) => isInView(recipe, 'favorites'))).toEqual([false, true]);
		expect(recipes.map((recipe) => isInView(recipe))).toEqual([true, true]);
	});

	it('counts recipes per view', () => {
		expect(countViews(recipes)).toEqual({ all: 2, favorites: 1, breakfast: 0, lunch: 1, dinner: 1, dessert: 0 });
	});
});
