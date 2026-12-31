import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// The branch the app reads from and writes to. Override to try things out without touching real recipes.
	define: { __DATA_REF__: JSON.stringify(process.env.DATA_REF || 'data') },
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter(),
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}` }
		})
	],
	test: { include: ['src/**/*.test.ts'] }
});
