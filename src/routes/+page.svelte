<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { DEFAULT_ACCENT, setAccent, storedAccent } from '../lib/accent';
	import DeleteDialog from '../lib/components/DeleteDialog.svelte';
	import LoginDialog from '../lib/components/LoginDialog.svelte';
	import Logo from '../lib/components/Logo.svelte';
	import MealBar from '../lib/components/MealBar.svelte';
	import RecipeCard from '../lib/components/RecipeCard.svelte';
	import RecipeDialog from '../lib/components/RecipeDialog.svelte';
	import { countViews, isInView, matches, popularTags, type View } from '../lib/filter';
	import { canEdit } from '../lib/github';
	import type { Recipe } from '../lib/models';
	import { loadRecipes, setFavorite, type SaveResult } from '../lib/recipeStore';
	import { isDark, setDark } from '../lib/theme';
	import { clearToken, storedToken } from '../lib/token';

	type Dialog =
		| { type: 'login' }
		| { type: 'add' }
		| { type: 'edit'; recipe: Recipe }
		| { type: 'delete'; recipe: Recipe };

	let recipes = $state.raw<Recipe[]>([]);
	let loading = $state(true);
	let loadError = $state('');
	let token = $state<string | null>(null);
	let dialog = $state<Dialog>();
	let notice = $state('');
	let accent = $state<string | null>(null);
	let dark = $state(false);

	let query = $state('');
	let selectedTags = $state<string[]>([]);
	let view = $state<View>();

	/** Favorite changes that are still being saved, shown right away. */
	const pending = new SvelteMap<string, boolean>();
	let lastSave: Promise<unknown> = Promise.resolve();
	const shown = $derived(
		recipes.map((recipe) =>
			pending.has(recipe.id) ? { ...recipe, favorite: pending.get(recipe.id) } : recipe
		)
	);

	const popular = $derived(popularTags(recipes));
	// Keep a selected tag visible even if it drops out of the popular ones, so it can be deselected.
	const tagFilters = $derived([...new Set([...popular, ...selectedTags])]);
	/** Matching search and tags; the bottom bar counts these per tab. */
	const found = $derived(shown.filter((recipe) => matches(recipe, query, selectedTags)));
	const visible = $derived(
		found.filter((recipe) => isInView(recipe, view)).sort((a, b) => a.name.localeCompare(b.name))
	);
	const viewCounts = $derived(countViews(found));

	onMount(async () => {
		accent = storedAccent();
		dark = isDark();
		// Show the published list right away; reading the data branch takes a few seconds.
		await showPublished();
		const stored = storedToken();
		if (!stored) return;
		try {
			if (await canEdit(stored)) {
				token = stored;
				await reload();
			} else {
				clearToken();
			}
		} catch (error) {
			console.error(error);
		}
	});

	/** The list built into the site, which lags a few minutes behind the latest saves. */
	async function showPublished() {
		try {
			const response = await fetch(resolve('recipes.json'), { cache: 'no-cache' });
			if (!response.ok) throw new Error(`Loading the list failed with ${response.status}`);
			recipes = await response.json();
			loadError = '';
		} catch (error) {
			console.error(error);
			loadError = 'The recipes could not be loaded. Please reload the page.';
		}
		loading = false;
	}

	/** Editors read the data branch directly; everyone else gets the published list. */
	async function reload() {
		if (!token) return showPublished();
		try {
			recipes = await loadRecipes(token);
			loadError = '';
		} catch (error) {
			console.error(error);
			notice = 'Could not read the latest recipes, showing the published list.';
		}
	}

	function chooseAccent(color: string | null) {
		accent = color;
		setAccent(color);
	}

	function toggleDark() {
		dark = !dark;
		setDark(dark);
	}

	function toggleTag(tag: string) {
		selectedTags = selectedTags.includes(tag)
			? selectedTags.filter((selected) => selected !== tag)
			: [...selectedTags, tag];
	}

	async function toggleFavorite(recipe: Recipe) {
		if (!token) return;
		const editor = token;
		const favorite = !recipe.favorite;
		pending.set(recipe.id, favorite);
		// One save at a time, so that quick taps on several recipes don't compete for the branch.
		const save = lastSave.then(() => setFavorite(editor, recipe, favorite));
		lastSave = save.catch(() => {});
		try {
			const result = await save;
			recipes = recipes.map((other) => (other.id === recipe.id ? { ...other, favorite } : other));
			if (!result.rebuildTriggered) {
				notice = 'Saved, but the public site could not be rebuilt. It will catch up with the next save.';
			}
		} catch (error) {
			console.error(error);
			notice = `The favorite for "${recipe.name}" could not be saved. Please try again.`;
		}
		pending.delete(recipe.id);
	}

	async function changed(result: SaveResult) {
		dialog = undefined;
		notice = result.rebuildTriggered
			? 'Saved. Visitors who are not signed in will see the change in a few minutes.'
			: 'Saved, but the public site could not be rebuilt. It will catch up with the next save.';
		await reload();
	}

	function logIn(newToken: string) {
		token = newToken;
		dialog = undefined;
		reload();
	}

	function logOut() {
		clearToken();
		token = null;
		notice = '';
		reload();
	}
</script>

<header class="mb-4 flex flex-wrap items-center gap-3">
	<Logo class="h-9" />
	<input class="field order-last sm:order-none sm:w-80" type="search" placeholder="Search recipes..." aria-label="Search recipes" bind:value={query} />
	{#if token}
		<button type="button" class="btn btn-primary order-last sm:order-none" onclick={() => (dialog = { type: 'add' })}>Add recipe +</button>
	{/if}
	<div class="ml-auto flex items-center gap-2">
		{#if accent}
			<button type="button" class="cursor-pointer text-sm text-stone-500 hover:text-stone-900" onclick={() => chooseAccent(null)}>Reset color</button>
		{/if}
		<input type="color" class="size-9 cursor-pointer" aria-label="Accent color" title="Accent color" value={accent ?? DEFAULT_ACCENT} oninput={(event) => chooseAccent(event.currentTarget.value)} />
		<button type="button" class="btn btn-secondary size-9 !p-0" aria-label="Dark mode" aria-pressed={dark} title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onclick={toggleDark}>{dark ? '☀️' : '🌙'}</button>
		{#if token}
			<button type="button" class="btn btn-secondary" onclick={logOut}>Sign out</button>
		{:else}
			<button type="button" class="btn btn-secondary" onclick={() => (dialog = { type: 'login' })}>Sign in</button>
		{/if}
	</div>
</header>

{#if tagFilters.length}
	<div class="mb-5 flex flex-wrap items-center gap-2">
		<span class="text-sm text-stone-500">Popular tags:</span>
		{#each tagFilters as tag (tag)}
			<button type="button" aria-pressed={selectedTags.includes(tag)} class={['chip cursor-pointer py-1', selectedTags.includes(tag) ? 'bg-accent-600 text-accent-contrast' : 'bg-stone-200 text-stone-700 hover:bg-stone-300']} onclick={() => toggleTag(tag)}>{tag}</button>
		{/each}
	</div>
{/if}

{#if notice}
	<p role="status" class="mb-4 flex justify-between gap-3 rounded-lg bg-accent-50 px-3 py-2 text-sm text-accent-900">
		{notice}
		<button type="button" class="cursor-pointer" aria-label="Dismiss" onclick={() => (notice = '')}>×</button>
	</p>
{/if}

{#if loading}
	<p class="text-stone-500">Loading recipes…</p>
{:else if loadError}
	<p role="alert" class="text-red-600">{loadError}</p>
{:else}
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
		{#each visible as recipe (recipe.id)}
			<RecipeCard
				{recipe}
				onedit={token ? () => (dialog = { type: 'edit', recipe }) : undefined}
				ondelete={token ? () => (dialog = { type: 'delete', recipe }) : undefined}
				onfavorite={token ? () => toggleFavorite(recipe) : undefined}
				saving={pending.has(recipe.id)}
			/>
		{/each}
	</div>
	{#if !visible.length}<p class="text-stone-500">No recipes found.</p>{/if}
{/if}

<MealBar bind:selected={view} counts={viewCounts} />

{#if dialog?.type === 'login'}
	<LoginDialog onclose={() => (dialog = undefined)} onlogin={logIn} />
{:else if token && dialog?.type === 'add'}
	<RecipeDialog {token} onclose={() => (dialog = undefined)} onsaved={changed} />
{:else if token && dialog?.type === 'edit'}
	<RecipeDialog {token} recipe={dialog.recipe} onclose={() => (dialog = undefined)} onsaved={changed} />
{:else if token && dialog?.type === 'delete'}
	<DeleteDialog {token} recipe={dialog.recipe} onclose={() => (dialog = undefined)} ondeleted={changed} />
{/if}
