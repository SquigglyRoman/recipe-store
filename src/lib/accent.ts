import { asset } from '$app/paths';
import { LOGO_DARK, LOGO_LIGHT } from './logo';

/** What the color picker shows while no color is chosen; matches --accent in app.css. */
export const DEFAULT_ACCENT = '#f54900';
const KEY = 'accentColor';

export function storedAccent(): string | null {
	const color = localStorage.getItem(KEY);
	return color && /^#[0-9a-f]{6}$/i.test(color) ? color : null;
}

/** Remembers the color in this browser and shows it; null restores the original look. */
export function setAccent(color: string | null): void {
	if (color) localStorage.setItem(KEY, color);
	else localStorage.removeItem(KEY);
	applyAccent(color);
}

export function applyAccent(color: string | null): void {
	const dark = color && `color-mix(in oklab, ${color} 65%, var(--shade))`;
	const properties = {
		'--accent': color,
		'--accent-contrast': color && (isLight(color) ? 'black' : 'white'),
		'--logo-light': color,
		'--logo-dark': dark
	};
	for (const [name, value] of Object.entries(properties)) {
		if (value) document.documentElement.style.setProperty(name, value);
		else document.documentElement.style.removeProperty(name);
	}
	const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
	if (icon) icon.href = color ? favicon(color) : asset('favicon.png');
}

function isLight(color: string): boolean {
	const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
	return 0.299 * r + 0.587 * g + 0.114 * b > 160;
}

function favicon(color: string): string {
	// The inner <svg> cuts off the lettering below the mark. An icon cannot use color-mix everywhere,
	// so the darker shade is a translucent black layer on top.
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1548 978"><svg width="1548" height="978" viewBox="0 0 1548 978"><path fill="${color}" d="${LOGO_LIGHT}"/><path fill="${color}" d="${LOGO_DARK}"/><path fill="black" fill-opacity=".35" d="${LOGO_DARK}"/></svg></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
