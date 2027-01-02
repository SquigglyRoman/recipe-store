import { describe, expect, it } from 'vitest';
import { countViews, isInView, matches, popularTags, suggestions, withoutLastWord } from './filter';
import { dropRepeatedTags } from './models';

const none = { tags: [], carbs: [], kitchens: [] };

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
		expect(matches(gnocchi, query, { ...none, tags })).toBe(expected);
	});

	it('searches the page text, carbs and kitchens, ignoring accents', () => {
		const ramen = { name: 'Ramen', tags: [], carbs: ['Nudeln' as const], kitchens: ['Japanisch' as const] };
		expect(matches(ramen, 'asiatisch nudel', none)).toBe(true);
		expect(matches(ramen, 'susskartoffel', none, 'Süßkartoffel')).toBe(true);
		expect(matches(ramen, 'miso', none)).toBe(false);
		expect(matches(ramen, '', { ...none, carbs: ['Reis', 'Nudeln'] })).toBe(true);
		expect(matches(ramen, '', { ...none, carbs: ['Nudeln'], kitchens: ['Indisch'] })).toBe(false);
	});
});

describe('suggestions', () => {
	const recipes = [
		{ tags: ['Kartoffel', 'Kartoffelpuffer'], carbs: ['Kartoffeln' as const], kitchens: [], categories: [] }
	];

	it('offers filters for the last word and hides tags that repeat them', () => {
		expect(suggestions(recipes, 'gut kart', none).map(({ kind, value }) => `${kind} ${value}`)).toEqual([
			'carb Kartoffeln',
			'tag Kartoffelpuffer'
		]);
		expect(suggestions(recipes, 'kart ', none)).toEqual([]);
		expect(withoutLastWord('gut kart')).toBe('gut ');
	});
});

describe('dropRepeatedTags', () => {
	it('removes tags that say the same as a carb or kitchen', () => {
		expect(dropRepeatedTags(['Reis', 'Asiatisch', 'Japan', 'Vegan'], ['Reis'], ['Japanisch'])).toEqual(['Vegan']);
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
