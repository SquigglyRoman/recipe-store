<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page as location } from '$app/state';
	import { onMount } from 'svelte';
	import PageEditor from '../../lib/components/PageEditor.svelte';
	import RecipeView from '../../lib/components/RecipeView.svelte';
	import type { Recipe } from '../../lib/models';
	import { loadRecipePage, readAgain, savePage, type PageInput } from '../../lib/pageStore';
	import type { RecipePage } from '../../lib/recipePage';
	import { editorToken, publishedRecipes } from '../../lib/session';
	import { fileUrl } from '../../lib/urls';

	let token = $state<string | null>(null);
	let shown = $state.raw<{ recipe: Recipe; page: RecipePage }>();
	let failed = $state(false);
	let editing = $state(false);
	let notice = $state('');
	let starting = $state(false);

	onMount(async () => {
		const id = location.url.searchParams.get('id') ?? '';
		try {
			token = await editorToken().catch(() => null);
			shown = await loadRecipePage(token, id, publishedRecipes);
			editing = !!token && location.url.searchParams.has('edit');
		} catch (error) {
			console.error(error);
			failed = true;
		}
	});

	async function save(input: PageInput) {
		const { recipe } = shown!;
		const { rebuildTriggered } = await savePage(token!, recipe.id, input);
		shown = await loadRecipePage(token, recipe.id, publishedRecipes);
		editing = false;
		notice = rebuildTriggered
			? 'Saved. Visitors who are not signed in will see the change in a few minutes.'
			: 'Saved, but the public site could not be rebuilt. It will catch up with the next save.';
		scrollTo(0, 0);
	}

	async function rereadPdf() {
		starting = true;
		try {
			const { started } = await readAgain(token!, shown!.recipe);
			editing = false;
			if (started) await goto(resolve('/'));
			else notice = 'The reading could not be started. Use "Try again" in the recipe list.';
		} catch (error) {
			console.error(error);
			notice = 'The reading could not be started, please try again.';
		}
		starting = false;
	}
</script>

<svelte:head>{#if shown}<title>{shown.recipe.name}</title>{/if}</svelte:head>

<div class="-mx-4 -mt-5 -mb-24 min-h-screen bg-accent-50 px-4 pt-4 pb-10">
	<div class={['mx-auto flex flex-col gap-4', editing ? 'max-w-7xl' : 'max-w-5xl']}>
		<nav class="flex items-center justify-between gap-3">
			<a class="text-sm text-stone-600 hover:text-stone-900" href={resolve('/')}>← All recipes</a>
			{#if token && shown && !editing}
				<button type="button" class="btn btn-secondary" onclick={() => ((editing = true), (notice = ''))}>✎ Edit</button>
			{:else if editing}
				<button type="button" class="btn btn-secondary" disabled={starting} onclick={rereadPdf}>{starting ? 'Starting…' : 'Read the PDF again'}</button>
			{/if}
		</nav>

		{#if notice}<p role="status" class="rounded-lg bg-white px-3 py-2 text-sm">{notice}</p>{/if}

		{#if failed}
			<p role="alert" class="text-red-600">This recipe page could not be loaded. A new one can take a few minutes to appear.</p>
		{:else if !shown}
			<p class="text-stone-500">Loading recipe…</p>
		{:else if editing}
			<PageEditor
				initial={{ ...shown.recipe, page: shown.page }}
				currentPicture={shown.recipe.image ? fileUrl(shown.recipe.id, shown.recipe.image) : undefined}
				onsave={save}
				oncancel={() => (editing = false)}
			/>
		{:else}
			<RecipeView recipe={shown.recipe} page={shown.page} />
		{/if}
	</div>
</div>
