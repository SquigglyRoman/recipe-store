<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page as location } from '$app/state';
	import { onMount } from 'svelte';
	import Compare from '../../lib/components/Compare.svelte';
	import PageEditor from '../../lib/components/PageEditor.svelte';
	import SourceButton from '../../lib/components/SourceButton.svelte';
	import { cleanCategories } from '../../lib/models';
	import { discardDraft, loadDrafts, loadRecipePage, publishDraft, type PageInput, type PendingDraft } from '../../lib/pageStore';
	import type { RecipePage } from '../../lib/recipePage';
	import { loadRecipes } from '../../lib/recipeStore';
	import { editorToken, publishedRecipes } from '../../lib/session';
	import { draftFileUrl, fileUrl } from '../../lib/urls';
	import type { Recipe } from '../../lib/models';

	let token = $state<string | null>(null);
	let pending = $state.raw<PendingDraft>();
	/** The recipe a draft belongs to, and its page if it has one already. */
	let existing = $state.raw<{ recipe: Recipe; page?: RecipePage }>();
	/** The page to edit; unset while the user still compares. */
	let reviewed = $state.raw<RecipePage>();
	let error = $state('');

	onMount(async () => {
		const id = location.url.searchParams.get('draft');
		try {
			token = await editorToken();
			if (!token) {
				error = 'Sign in on the recipe list to review drafts.';
				return;
			}
			const found = (await loadDrafts(token)).find((draft) => draft.id === id);
			if (!found?.draft || found.job.status !== 'ready') {
				error = 'There is no draft to review here.';
				return;
			}
			const { recipe: recipeId } = found.job;
			if (recipeId) {
				const recipe = (await loadRecipes(token)).find((other) => other.id === recipeId);
				if (!recipe) {
					error = 'The recipe of this draft was deleted. Discard the draft in the recipe list.';
					return;
				}
				const page = recipe.hasPage ? (await loadRecipePage(token, recipeId, publishedRecipes)).page : undefined;
				existing = { recipe, page };
			}
			pending = found;
			if (!existing?.page) reviewed = found.draft.page;
		} catch (cause) {
			console.error(cause);
			error = 'The draft could not be loaded. Please try again.';
		}
	});

	/** The web page, or the PDF: of the recipe, or uploaded with the draft. */
	const source = $derived.by(() => {
		if (!pending) return;
		const { kind } = pending.job;
		if (kind === 'url') return { url: pending.job.source, pdf: false };
		const url = existing ? fileUrl(existing.recipe.id, existing.recipe.pdf) : draftFileUrl(pending.id, 'source.pdf');
		return { url, pdf: true };
	});

	async function publish(input: PageInput) {
		const { recipeId } = await publishDraft(token!, pending!, input);
		await goto(`${resolve('/recipe')}?id=${encodeURIComponent(recipeId)}`);
	}

	async function discard() {
		if (!confirm('Discard this draft?')) return;
		try {
			await discardDraft(token!, pending!.id);
			await goto(resolve('/'));
		} catch (cause) {
			console.error(cause);
			error = 'The draft could not be discarded. Please try again.';
		}
	}

	/** An existing recipe keeps its own title, tags and meals. */
	const details = $derived(
		existing?.recipe ??
			(pending?.draft && { ...pending.draft, categories: cleanCategories(pending.draft.categories) })
	);
</script>

<div class="mx-auto flex max-w-7xl flex-col gap-4">
	<nav class="flex flex-wrap items-center justify-between gap-3">
		<a class="text-sm text-stone-600 hover:text-stone-900" href={resolve('/')}>← All recipes</a>
		{#if pending}<span class="text-sm text-stone-500">from {pending.job.source}</span>{/if}
	</nav>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-lg font-semibold">
			{existing?.page && !reviewed ? `New reading of ${existing.recipe.name}` : 'Review draft'}
			<span class="chip bg-accent-100 text-accent-800">New</span>
		</h1>
		{#if source}<SourceButton {...source} />{/if}
	</div>

	{#if error}
		<p role="alert" class="text-red-600">{error}</p>
	{:else if !pending?.draft || !details}
		<p class="text-stone-500">Loading draft…</p>
	{:else if !reviewed}
		<Compare yours={existing!.page!} theirs={pending.draft.page} onapply={(page) => (reviewed = page)} ondiscard={discard} />
	{:else}
		<PageEditor
			initial={{ name: details.name, tags: details.tags, categories: details.categories, page: reviewed }}
			currentPicture={existing?.recipe.image ? fileUrl(existing.recipe.id, existing.recipe.image) : undefined}
			draft={{ ...pending.draft, id: pending.id }}
			saveLabel="Save recipe"
			cancelLabel="Discard"
			onsave={publish}
			oncancel={discard}
		/>
	{/if}
</div>
