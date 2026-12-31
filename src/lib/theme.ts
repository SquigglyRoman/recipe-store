// app.html reads the same key before the first paint.
const KEY = 'theme';

export function isDark(): boolean {
	return document.documentElement.classList.contains('dark');
}

/** Switches between light and dark and remembers the choice in this browser. */
export function setDark(dark: boolean): void {
	document.documentElement.classList.toggle('dark', dark);
	localStorage.setItem(KEY, dark ? 'dark' : 'light');
}
