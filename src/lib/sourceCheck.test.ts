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
		expect(checkSteps(page('Luftdicht aufbewahren und die Zwiebeln kurz anbraten.'), source)).toHaveLength(1);
	});

	it('flags nothing if the source has next to no text', () => {
		expect(checkSteps(page('Zuerst werden alle Zwiebeln goldbraun geröstet.'), 'Rezept 1 von 1')).toEqual([]);
	});

	it('flags nothing if the text of the source lacks the steps', () => {
		expect(checkSteps(page('Zuerst werden alle Zwiebeln in der Pfanne goldbraun geröstet.'), source)).toEqual([]);
	});

	it('reads past ligatures the PDF text has no letters for', () => {
		const broken = `${'filler '.repeat(50)}Die Karto\uFFFDeln in Sti\uFFFDe schneiden und mit dem Lö\uFFFDel o\uFFFD wenden.`;
		expect(checkSteps(page('Die Kartoffeln in Stifte schneiden und mit dem Löffel oft wenden.'), broken)).toEqual([]);
	});
});
