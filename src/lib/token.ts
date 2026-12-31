const KEY = 'apiToken';

export function storedToken(): string | null {
	// The previous app kept the token in a cookie; move it over so nobody has to enter it again.
	const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(`${KEY}=`));
	if (cookie) {
		localStorage.setItem(KEY, decodeURIComponent(cookie.slice(KEY.length + 1)));
		// The old cookie was set for path "/".
		document.cookie = `${KEY}=; Max-Age=0; path=/`;
	}
	return localStorage.getItem(KEY);
}

export function saveToken(token: string): void {
	localStorage.setItem(KEY, token);
}

export function clearToken(): void {
	localStorage.removeItem(KEY);
}
