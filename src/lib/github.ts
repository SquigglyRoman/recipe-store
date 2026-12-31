import { OWNER, REPO } from './config';

export class GitHubError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
	}
}

export async function github<T>(token: string, path: string, method = 'GET', body?: unknown): Promise<T> {
	const response = await fetch(`https://api.github.com${path}`, {
		method,
		// GitHub lets browsers cache responses for a minute, which would hand us an outdated branch head.
		cache: 'no-store',
		headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	if (!response.ok) {
		throw new GitHubError(response.status, `${method} ${path} failed with ${response.status}`);
	}
	return (response.status === 204 ? undefined : await response.json()) as T;
}

export const repoPath = `/repos/${OWNER}/${REPO}`;

/** Whether the token is valid and belongs to someone who may push to the repository. */
export async function canEdit(token: string): Promise<boolean> {
	try {
		const repo = await github<{ permissions?: { push?: boolean } }>(token, repoPath);
		return repo.permissions?.push === true;
	} catch (error) {
		if (error instanceof GitHubError && [401, 403, 404].includes(error.status)) return false;
		throw error;
	}
}
