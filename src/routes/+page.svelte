<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { DEFAULT_ACCENT, setAccent, storedAccent } from '../lib/accent';
	import AssistantDialog from '../lib/components/AssistantDialog.svelte';
	import DeleteDialog from '../lib/components/DeleteDialog.svelte';
	import DraftList from '../lib/components/DraftList.svelte';
	import LoginDialog from '../lib/components/LoginDialog.svelte';
	import Logo from '../lib/components/Logo.svelte';
	import MealBar from '../lib/components/MealBar.svelte';
	import RecipeCard from '../lib/components/RecipeCard.svelte';
	import RecipeDialog from '../lib/components/RecipeDialog.svelte';
	import SearchBox from '../lib/components/SearchBox.svelte';
	import {
		countViews,
		inName,
		isInView,
		matches,
		popularTags,
		suggestions,
		withoutLastWord,
		type Suggestion,
		type View
	} from '../lib/filter';
	import { countDrafts, loadDrafts, readAgain, type PendingDraft } from '../lib/pageStore';
	import type { Carb, Kitchen, Recipe } from '../lib/models';
	import { loadRecipes, setFavorite, type SaveResult } from '../lib/recipeStore';
	import { isDark, setDark } from '../lib/theme';
	import { editorToken, publishedRecipes, publishedTexts } from '../lib/session';
	import { clearToken, storedToken } from '../lib/token';
	import type { Snapshot } from './$types';

	type Dialog =
		| { type: 'login' }
		| { type: 'add' }
		| { type: 'assistant' }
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
	let carbs = $state<Carb[]>([]);
	let kitchens = $state<Kitchen[]>([]);
	/** Page texts of the published site, loaded once someone searches. Editors have their own. */
	let texts = $state.raw<Record<string, string>>({});
	let textsRequested = false;

	let drafts = $state.raw<PendingDraft[]>([]);
	let now = $state(Date.now());
	/** The drafts themselves are only read once asked for. */
	let showDrafts = $state(false);
	let draftCount = $state(0);

	// Coming back from a recipe page keeps the search.
	export const snapshot: Snapshot<{ query: string; selectedTags: string[]; view?: View; carbs: Carb[]; kitchens: Kitchen[] }> = {
		capture: () => ({ query, selectedTags: [...selectedTags], view, carbs: [...carbs], kitchens: [...kitchens] }),
		restore: (saved) => {
			({ query, selectedTags, view, carbs = [], kitchens = [] } = saved);
			if (query) loadTexts();
		}
	};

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
	const filters = $derived({ tags: selectedTags, carbs, kitchens });
	const found = $derived(
		shown.filter((recipe) => matches(recipe, query, filters, recipe.searchText ?? (recipe.hasPage ? texts[recipe.id] : '')))
	);
	/** With something typed, recipes named like it come first. */
	const visible = $derived(
		found
			.filter((recipe) => isInView(recipe, view))
			.sort((a, b) => Number(inName(b, query)) - Number(inName(a, query)) || a.name.localeCompare(b.name))
	);
	const options = $derived(suggestions(shown, query, { ...filters, view }));
	const chips = $derived([
		...carbs.map((value) => ({ label: `Carbs: ${value}`, remove: () => (carbs = carbs.filter((other) => other !== value)) })),
		...kitchens.map((value) => ({ label: `Kitchen: ${value}`, remove: () => (kitchens = kitchens.filter((other) => other !== value)) }))
	]);

	async function loadTexts() {
		if (textsRequested) return;
		textsRequested = true;
		try {
			texts = await publishedTexts();
		} catch (error) {
			// Names, tags, carbs and kitchens are still searched; the next focus tries again.
			console.error(error);
			textsRequested = false;
		}
	}

	function pick(suggestion: Suggestion) {
		query = withoutLastWord(query);
		if (suggestion.kind === 'carb') carbs = [...carbs, suggestion.value];
		else if (suggestion.kind === 'kitchen') kitchens = [...kitchens, suggestion.value];
		else if (suggestion.kind === 'meal') view = suggestion.value;
		else toggleTag(suggestion.value);
	}
	const viewCounts = $derived(countViews(found));

	onMount(async () => {
		accent = storedAccent();
		dark = isDark();
		// Asked before anything else, so that the button is there as soon as possible.
		const stored = storedToken();
		if (stored) checkDrafts(stored);
		// Show the published list right away; reading the data branch takes a few seconds.
		await showPublished();
		try {
			token = await editorToken();
			if (token) await reload();
		} catch (error) {
			console.error(error);
		}
	});

	async function checkDrafts(editor: string) {
		try {
			const count = await countDrafts(editor);
			if (storedToken() === editor) draftCount = count;
		} catch (error) {
			console.error(error);
		}
	}

	let openingDrafts = $state(false);

	async function openDrafts() {
		showDrafts = true;
		openingDrafts = !drafts.length;
		await reloadDrafts();
		openingDrafts = false;
	}

	async function reloadDrafts() {
		if (!token) return void (drafts = []);
		const editor = token;
		try {
			const loaded = await loadDrafts(editor);
			if (token !== editor) return;
			drafts = loaded;
			draftCount = loaded.length;
			now = Date.now();
		} catch (error) {
			console.error(error);
			notice = 'Could not read the drafts.';
		}
	}

	// Look for results while something is being read.
	const reading = $derived(drafts.some((draft) => draft.job.status === 'reading'));
	$effect(() => {
		if (!reading) return;
		const timer = setInterval(reloadDrafts, 15_000);
		return () => clearInterval(timer);
	});

	async function showPublished() {
		try {
			recipes = await publishedRecipes();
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
		const drafted = showDrafts ? reloadDrafts() : checkDrafts(token);
		try {
			recipes = await loadRecipes(token);
			loadError = '';
		} catch (error) {
			console.error(error);
			notice = 'Could not read the latest recipes, showing the published list.';
		}
		await drafted;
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

	/** A recipe with a page is edited there, one without in the form. */
	function edit(recipe: Recipe) {
		if (recipe.hasPage) goto(`${resolve('/recipe')}?id=${encodeURIComponent(recipe.id)}&edit`);
		else dialog = { type: 'edit', recipe };
	}

	/** Recipes whose reading is being started, so that it isn't started twice. */
	const converting = new Set<string>();

	async function convert(recipe: Recipe) {
		if (!token || converting.has(recipe.id)) return;
		converting.add(recipe.id);
		if (draftCount) await openDrafts();
		if (drafts.some((draft) => draft.job.recipe === recipe.id)) {
			notice = `"${recipe.name}" already has a draft under "Not published yet".`;
			scrollTo(0, 0);
			converting.delete(recipe.id);
			return;
		}
		notice = `Starting to read "${recipe.name}"…`;
		try {
			await readingStarted((await readAgain(token, recipe)).started);
		} catch (error) {
			console.error(error);
			notice = 'The reading could not be started, please try again.';
		}
		converting.delete(recipe.id);
	}

	async function readingStarted(started: boolean) {
		dialog = undefined;
		notice = started ? '' : 'The reading could not be started. Use "Try again" below.';
		await openDrafts();
		scrollTo(0, 0);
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
		drafts = [];
		draftCount = 0;
		showDrafts = false;
		notice = '';
		reload();
	}
</script>

<svelte:head><title>Recipe store</title></svelte:head>

<header class="mb-4 flex flex-wrap items-center gap-3">
	<Logo class="h-9" />
	<SearchBox class="order-last w-full sm:order-none sm:w-80" bind:query {options} onpick={pick} onfocus={loadTexts} />
	{#if token}
		<button type="button" class="btn btn-primary order-last sm:order-none" onclick={() => (dialog = { type: 'add' })}>Add recipe</button>
		{#if draftCount}
			<button type="button" class="btn btn-secondary relative order-last sm:order-none" aria-label="Drafts ({draftCount})" aria-expanded={showDrafts} aria-busy={openingDrafts} onclick={() => (showDrafts ? (showDrafts = false) : openDrafts())}>
				Drafts
				<span aria-hidden="true" class="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1 text-xs font-bold text-accent-contrast">
					{#if openingDrafts}
						<span class="size-3 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
					{:else}
						{draftCount > 9 ? '9+' : draftCount}
					{/if}
				</span>
			</button>
		{/if}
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

{#if chips.length}
	<div class="mb-5 flex flex-wrap gap-2">
		{#each chips as chip (chip.label)}
			<button type="button" class="chip cursor-pointer bg-accent-600 py-1 text-accent-contrast" aria-label="Remove filter {chip.label}" onclick={chip.remove}>{chip.label} ×</button>
		{/each}
	</div>
{/if}

{#if notice}
	<p role="status" class="mb-4 flex justify-between gap-3 rounded-lg bg-accent-50 px-3 py-2 text-sm text-accent-900">
		{notice}
		<button type="button" class="cursor-pointer" aria-label="Dismiss" onclick={() => (notice = '')}>×</button>
	</p>
{/if}

{#if token && showDrafts && drafts.length}
	<DraftList
		{token}
		{drafts}
		recipes={shown}
		{now}
		onchanged={reloadDrafts}
		onadd={() => (dialog = { type: 'add' })}
		onassistant={() => (dialog = { type: 'assistant' })}
		onerror={(message) => (notice = message)}
	/>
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
				onedit={token ? () => edit(recipe) : undefined}
				ondelete={token ? () => (dialog = { type: 'delete', recipe }) : undefined}
				onconvert={token ? () => convert(recipe) : undefined}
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
	<RecipeDialog {token} onclose={() => (dialog = undefined)} onsaved={changed} onassistant={() => (dialog = { type: 'assistant' })} />
{:else if token && dialog?.type === 'assistant'}
	<AssistantDialog {token} onclose={() => (dialog = undefined)} onback={() => (dialog = { type: 'add' })} onstarted={readingStarted} />
{:else if token && dialog?.type === 'edit'}
	<RecipeDialog {token} recipe={dialog.recipe} onclose={() => (dialog = undefined)} onsaved={changed} onreading={readingStarted} />
{:else if token && dialog?.type === 'delete'}
	<DeleteDialog {token} recipe={dialog.recipe} onclose={() => (dialog = undefined)} ondeleted={changed} />
{/if}
