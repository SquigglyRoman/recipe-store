import { describe, expect, it } from 'vitest';
import type { RecipePage } from './recipePage';
import { checkSteps } from './sourceCheck';

const source = `${'filler '.repeat(50)}Die Zwiebeln kurz anbranten und luftdicht verschlossenen aufbewahren.`;
const page = (text: string): RecipePage => ({ version: 1, language: 'de', ingredients: [], steps: [{ title: '', text: [text] }] });

describe('checkSteps', () => {
	it('accepts fixed typos', () => {
		expect(checkSteps(page('Die Zwiebeln kurz anbraten und luftdicht verschlossen aufbewahren.'), source)).toEqual([]);
	});

	it('flags rewritten steps', () => {
		expect(checkSteps(page('Zuerst werden alle Zwiebeln in der Pfanne goldbraun geröstet.'), source)).toHaveLength(1);
	});
});
