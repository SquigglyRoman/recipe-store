// Amounts are marked inside otherwise plain strings:
//   {128 g}  stated by the source       {+128 g}  added to a step, shown in brackets
//   {=180 °C}  converts but never scales
// Also used by scripts/read-recipe.ts.
import type { Language, RecipePage } from './recipePage.ts';

export const UNITS = ['g', 'kg', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'oz', 'lb', '°C', '°F', 'cm', 'in'] as const;
export type Unit = (typeof UNITS)[number];

/** Null shows the amounts as the source wrote them. */
export type System = 'metric' | 'imperial' | null;

export interface Amount {
	kind: 'stated' | 'added' | 'fixed';
	/** One number, or the two ends of a range. */
	values: number[];
	unit?: Unit;
	/** The numbers as written. */
	written: string[];
}

export type Segment = string | Amount;

const NUMBER = String.raw`\d+ \d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?`;
const AMOUNT = new RegExp(String.raw`^([+=]?)\s*(${NUMBER})(?:\s*[-–]\s*(${NUMBER}))?\s*(\D*?)\s*$`);

export function parseNumber(text: string): number {
	const [first, second] = text.trim().replace(',', '.').split(' ');
	const single = (part: string) => {
		const [top, bottom] = part.split('/');
		return bottom === undefined ? Number(top) : Number(top) / Number(bottom);
	};
	return second ? single(first) + single(second) : single(first);
}

function parseAmount(inner: string): Amount | null {
	const match = AMOUNT.exec(inner);
	if (!match) return null;
	const [, marker, from, to, unit] = match;
	if (unit && !(UNITS as readonly string[]).includes(unit)) return null;
	const written = to ? [from, to] : [from];
	const values = written.map(parseNumber);
	if (!values.every((value) => Number.isFinite(value))) return null;
	const kind = marker === '+' ? 'added' : marker === '=' ? 'fixed' : 'stated';
	return { kind, values, unit: (unit || undefined) as Unit | undefined, written };
}

/** Splits a string into plain text and amounts. Invalid markup stays as text. */
export function parseSegments(text: string): Segment[] {
	const segments: Segment[] = [];
	let plain = '';
	text.split(/(\{[^{}]*\})/).forEach((part, i) => {
		const amount = i % 2 ? parseAmount(part.slice(1, -1)) : null;
		if (!amount) {
			plain += part;
			return;
		}
		if (plain) segments.push(plain);
		segments.push(amount);
		plain = '';
	});
	if (plain) segments.push(plain);
	return segments;
}

/** The amount an ingredient can be scaled from: its only scaling one, or the first of alternatives. */
export function scalableAmount(line: string): Amount | null {
	const segments = parseSegments(line);
	const scaling = segments.filter((s): s is Amount => typeof s !== 'string' && s.kind !== 'fixed');
	if (scaling.length <= 1) return scaling[0] ?? null;
	const alternatives = scaling.slice(1).every((amount, i) => {
		const between = segments.slice(segments.indexOf(scaling[i]) + 1, segments.indexOf(amount));
		return between.some((s) => typeof s === 'string' && s.includes('/'));
	});
	return alternatives ? scaling[0] : null;
}

/** A "Tasse" is a kitchen measure of its own: it belongs to neither system and is never converted. */
const isTasse = (unit: Unit | undefined, language: Language) => unit === 'cup' && language === 'de';

/**
 * Which system the amounts are in as written, to mark it on the switch. A cup next to metric units is
 * a kitchen measure in a metric recipe, so only ounces, pounds, °F and inches speak against those.
 */
export function writtenSystem(lines: string[], language: Language): 'metric' | 'imperial' {
	const units = lines.flatMap(parseSegments).flatMap((s) => (typeof s !== 'string' && s.unit ? [s.unit] : []));
	const count = (...of: Unit[]) => units.filter((unit) => of.includes(unit)).length;
	const metric = count('g', 'kg', 'ml', 'l', '°C', 'cm');
	const imperial = count('oz', 'lb', '°F', 'in');
	const cups = isTasse('cup', language) ? 0 : count('cup');
	return imperial > metric || (!metric && cups > 0) ? 'imperial' : 'metric';
}

const CUP_ML = 236.588;

function convert(value: number, unit: Unit | undefined, system: System, language: Language): [number, Unit | undefined] {
	if (isTasse(unit, language)) return [value, unit];
	if (system === 'imperial') {
		if (unit === 'g' || unit === 'kg') {
			const grams = unit === 'kg' ? value * 1000 : value;
			return grams >= 453 ? [grams / 453.592, 'lb'] : [grams / 28.3495, 'oz'];
		}
		if (unit === 'ml' || unit === 'l') {
			const cups = (unit === 'l' ? value * 1000 : value) / CUP_ML;
			// Below a quarter cup, spoons are the only readable volume.
			if (cups >= 0.24) return [cups, 'cup'];
			return cups >= 1 / 16 ? [cups * 16, 'tbsp'] : [cups * 48, 'tsp'];
		}
		if (unit === '°C') return [(value * 9) / 5 + 32, '°F'];
		if (unit === 'cm') return [value / 2.54, 'in'];
	}
	if (system === 'metric') {
		if (unit === 'oz' || unit === 'lb') {
			const grams = value * (unit === 'oz' ? 28.3495 : 453.592);
			return grams >= 1000 ? [grams / 1000, 'kg'] : [grams, 'g'];
		}
		if (unit === 'cup') return [value * CUP_ML, 'ml'];
		if (unit === '°F') return [((value - 32) * 5) / 9, '°C'];
		if (unit === 'in') return [value * 2.54, 'cm'];
	}
	return [value, unit];
}

const FRACTIONS: [number, string][] = [[0, ''], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [1, '']];

const decimal = (value: number, language: Language) =>
	language === 'en' ? String(value) : String(value).replace('.', ',');

/** The number as the source wrote it, with fraction characters where they are exact. */
function exact(value: number, written: string, language: Language): string {
	const whole = Math.floor(value);
	const fraction = FRACTIONS.find(([f, glyph]) => glyph && Math.abs(value - whole - f) < 1e-6);
	return fraction ? `${whole || ''}${fraction[1]}` : written.replace(/[.,]/, language === 'en' ? '.' : ',');
}

/** A scaled or converted number, rounded to what one can measure in a kitchen. */
function rounded(value: number, unit: Unit | undefined, language: Language, toFive: boolean): string {
	if (unit === 'g' || unit === 'ml') {
		if (value < 0.95) return decimal(Math.max(0.1, Math.round(value * 10) / 10), language);
		return String(toFive && value >= 40 ? Math.round(value / 5) * 5 : Math.round(value));
	}
	if (unit === '°F') return String(Math.round(value / 5) * 5);
	if (unit === '°C' || value >= 10) return String(Math.round(value));
	let whole = Math.floor(value);
	const rest = value - whole;
	const [fraction, glyph] = FRACTIONS.reduce((best, next) =>
		Math.abs(next[0] - rest) < Math.abs(best[0] - rest) ? next : best
	);
	if (fraction === 1) whole += 1;
	return `${whole || ''}${glyph}` || '¼';
}

/** Units as the recipe's language writes them; `many` is used above one. */
const LABELS: Record<Language, Partial<Record<Unit, string | [string, string]>>> = {
	en: { cup: ['cup', 'cups'] },
	de: { tsp: 'TL', tbsp: 'EL', cup: ['Tasse', 'Tassen'], in: 'Zoll' },
	ru: { g: 'г', kg: 'кг', ml: 'мл', l: 'л', tsp: 'ч. л.', tbsp: 'ст. л.', cup: 'стак.', oz: 'унц.', lb: 'фунт.', cm: 'см', in: 'дюйм.' }
};

export interface Scale {
	factor: number;
	system: System;
	language: Language;
	/** Set for the amount the user entered, which must not be rounded away from it. */
	exact?: boolean;
}

export interface Measured {
	values: number[];
	unit?: Unit;
}

/** The amount's numbers after scaling and conversion, unrounded. */
export function measure(amount: Amount, scale: Pick<Scale, 'factor' | 'system' | 'language'>): Measured {
	const factor = amount.kind === 'fixed' ? 1 : scale.factor;
	// The larger end of a range decides the unit for both.
	const [, unit] = convert(amount.values.at(-1)! * factor, amount.unit, scale.system, scale.language);
	const values = amount.values.map((value) => {
		const [converted, own] = convert(value * factor, amount.unit, scale.system, scale.language);
		if (own === unit) return converted;
		const [perUnit] = convert(amount.values.at(-1)! * factor, amount.unit, scale.system, scale.language);
		return (perUnit * value) / amount.values.at(-1)!;
	});
	return { values, unit };
}

export function unitLabel(unit: Unit | undefined, value: number, language: Language): string {
	if (!unit) return '';
	const label = LABELS[language][unit] ?? unit;
	return typeof label === 'string' ? label : label[value > 1.1 ? 1 : 0];
}

export function formatAmount(amount: Amount, scale: Scale): string {
	const { values, unit } = measure(amount, scale);
	const unchanged = unit === amount.unit && (amount.kind === 'fixed' || Math.abs(scale.factor - 1) < 1e-9);
	const numbers = values.map((value, i) =>
		unchanged
			? exact(value, amount.written[i], scale.language)
			: rounded(value, unit, scale.language, !scale.exact)
	);
	const label = unitLabel(unit, values.at(-1)!, scale.language);
	const text = [...new Set(numbers)].join('–') + (label ? ` ${label}` : '');
	return amount.kind === 'added' ? `(${text})` : text;
}

/** How the scaler counts: by servings, by pieces, or by a plain factor without a yield. */
export type Yield = RecipePage['yield'];

/** The factor after one press of − (`direction` -1) or + (1). */
export function stepFactor(factor: number, amount: Yield, direction: 1 | -1): number {
	// Servings count in ones, pieces in quarters of the original number, a bare factor in halves.
	const perOne = !amount ? 2 : amount.unit === 'servings' ? amount.amount : 4;
	const now = factor * perOne;
	const next = direction > 0 ? Math.floor(now + 1e-6) + 1 : Math.max(1, Math.ceil(now - 1e-6) - 1);
	return next / perOne;
}

/** What stands between − and +. `approximate` after scaling from an amount the user has. */
export function yieldLabel(factor: number, amount: Yield, approximate: boolean): string {
	const about = approximate ? '~' : '';
	// Small numbers keep their fraction: a quarter more than one cake is not one cake.
	const count = (value: number) => rounded(value, undefined, 'en', false);
	if (!amount) return `${about}${rounded(factor, undefined, 'en', false)}×`;
	const { amount: from, max, unit } = amount;
	const to = max ?? from;
	const number = approximate
		? count(((from + to) / 2) * factor)
		: [...new Set([from, to].map((value) => count(value * factor)))].join('–');
	const word = unit === 'servings' && (number === '1' || number === '½') ? 'serving' : unit;
	return `${about}${number} ${word}`;
}
