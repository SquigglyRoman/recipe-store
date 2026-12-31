import { describe, expect, it } from 'vitest';
import {
	formatAmount,
	parseSegments,
	scalableAmount,
	stepFactor,
	yieldLabel,
	writtenSystem,
	type Amount,
	type Scale
} from './amounts';

function show(markup: string, scale: Partial<Scale> = {}): string {
	const [amount] = parseSegments(markup) as Amount[];
	return formatAmount(amount, { factor: 1, system: null, language: 'en', ...scale });
}

describe('markup', () => {
	it('shows the examples of the format', () => {
		expect(show('{128 g}')).toBe('128 g');
		expect(show('{+128 g}')).toBe('(128 g)');
		expect(show('{=180 °C}')).toBe('180 °C');
		expect(show('{1-1.5 tbsp}', { language: 'de' })).toBe('1–1½ EL');
		expect(show('{1/3 cup}')).toBe('⅓ cup');
		expect(show('{4}')).toBe('4');
	});

	it('keeps text that is not an amount', () => {
		expect(parseSegments('a {pinch} of {2 spoons}')).toEqual(['a {pinch} of {2 spoons}']);
		expect(parseSegments('add {2 g} salt')).toHaveLength(3);
	});

	it('leaves unscaled amounts as written', () => {
		expect(show('{1.2 kg}')).toBe('1.2 kg');
		expect(show('{1,5 l}', { language: 'de' })).toBe('1½ l');
		expect(show('{1,2 kg}', { language: 'de' })).toBe('1,2 kg');
		expect(show('{42 g}')).toBe('42 g');
	});
});

describe('scaling and units', () => {
	it('rounds grams to fives from 40 up, but never the fixed amounts', () => {
		expect(show('{128 g}', { factor: 2 })).toBe('255 g');
		expect(show('{13 g}', { factor: 2 })).toBe('26 g');
		expect(show('{128 g}', { factor: 2, exact: true })).toBe('256 g');
		expect(show('{=180 °C}', { factor: 3 })).toBe('180 °C');
	});

	it('rounds other units to fractions', () => {
		expect(show('{1 tbsp}', { factor: 7 / 6 })).toBe('1¼ tbsp');
		expect(show('{6}', { factor: 2.1 })).toBe('13');
	});

	it('turns weights into oz or lb and volumes into cups', () => {
		expect(show('{100 g}', { system: 'imperial' })).toBe('3½ oz');
		expect(show('{1 kg}', { system: 'imperial' })).toBe('2¼ lb');
		expect(show('{500 ml}', { system: 'imperial' })).toBe('2 cups');
		expect(show('{15 ml}', { system: 'imperial' })).toBe('1 tbsp');
		expect(show('{2 tbsp}', { system: 'imperial' })).toBe('2 tbsp');
		expect(show('{=180 °C}', { system: 'imperial' })).toBe('355 °F');
		expect(show('{8 cm}', { system: 'imperial' })).toBe('3¼ in');
	});

	it('converts imperial sources to metric', () => {
		expect(show('{1 cup}', { system: 'metric' })).toBe('235 ml');
		expect(show('{8 oz}', { system: 'metric' })).toBe('225 g');
		expect(show('{350 °F}', { system: 'metric' })).toBe('177 °C');
	});

	it('leaves a Tasse alone in both systems', () => {
		expect(show('{2 cup}', { system: 'metric', language: 'de' })).toBe('2 Tassen');
		expect(show('{1 cup}', { system: 'imperial', language: 'de' })).toBe('1 Tasse');
	});

	it('uses one unit for both ends of a range', () => {
		expect(show('{300-500 g}', { system: 'imperial' })).toBe('⅔–1 lb');
	});
});

describe('scalableAmount', () => {
	it('needs exactly one scaling amount, or alternatives', () => {
		expect(scalableAmount('{6} cloves garlic')?.values).toEqual([6]);
		expect(scalableAmount('Salz')).toBeNull();
		expect(scalableAmount('{1/3 cup} + {2 tbsp} sesame oil')).toBeNull();
		expect(scalableAmount('{2 tbsp} malt vinegar / {1.5 tbsp} white vinegar')?.values).toEqual([2]);
		expect(scalableAmount('{1} onion, {=2 cm} dice')?.values).toEqual([1]);
	});
});

describe('writtenSystem', () => {
	it('names the system of the source, mixed units included', () => {
		expect(writtenSystem(['{1 cup} Mehl', '{150 g} Margarine', '{=200 °C}'], 'de')).toBe('metric');
		expect(writtenSystem(['{1 cup} flour', '{=350 °F}'], 'en')).toBe('imperial');
		expect(writtenSystem(['{2 cup} flour'], 'en')).toBe('imperial');
		expect(writtenSystem(['{1 tbsp} oil', 'Salz'], 'de')).toBe('metric');
		expect(writtenSystem(['{2 cup} Mehl'], 'de')).toBe('metric');
	});
});

describe('yield', () => {
	const servings = { amount: 6, unit: 'servings' };
	const pieces = { amount: 20, max: 25, unit: 'Stück' };

	it('steps by servings, quarters of the pieces, or halves', () => {
		expect(stepFactor(1, servings, 1)).toBeCloseTo(7 / 6);
		expect(stepFactor(1 / 6, servings, -1)).toBeCloseTo(1 / 6);
		expect(stepFactor(1, pieces, 1)).toBe(1.25);
		expect(stepFactor(1, undefined, 1)).toBe(1.5);
		expect(stepFactor(0.5, undefined, -1)).toBe(0.5);
	});

	it('labels the current yield', () => {
		expect(yieldLabel(1, servings, false)).toBe('6 servings');
		expect(yieldLabel(13 / 6, servings, true)).toBe('~13 servings');
		expect(yieldLabel(1, pieces, false)).toBe('20–25 Stück');
		expect(yieldLabel(1.5, undefined, false)).toBe('1½×');
		expect(yieldLabel(1.25, { amount: 1, unit: 'Cheesecake' }, false)).toBe('1¼ Cheesecake');
	});
});
