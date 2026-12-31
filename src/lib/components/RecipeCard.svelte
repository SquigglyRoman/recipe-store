<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import type { Recipe } from '../models';
	import { fileUrl } from '../urls';

	let {
		recipe,
		onedit,
		ondelete,
		onconvert,
		onfavorite,
		saving = false
	}: {
		recipe: Recipe;
		/** Editing actions are only offered when these are given. */
		onedit?: () => void;
		ondelete?: () => void;
		/** Offered for a recipe without a page. */
		onconvert?: () => void;
		onfavorite?: () => void;
		/** While the favorite is being saved. */
		saving?: boolean;
	} = $props();

	let menuOpen = $state(false);

	function choose(action?: () => void) {
		menuOpen = false;
		action?.();
	}
</script>

<article class="relative flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm transition-shadow hover:shadow-md">
	<!-- A recipe with a page opens it; one without opens its PDF. -->
	<a
		href={recipe.hasPage ? `${resolve('/recipe')}?id=${encodeURIComponent(recipe.id)}` : fileUrl(recipe.id, recipe.pdf)}
		target={recipe.hasPage ? undefined : '_blank'}
		rel={recipe.hasPage ? undefined : 'noopener'}
		class="relative flex flex-1 flex-col"
	>
		<img
			src={recipe.image ? fileUrl(recipe.id, recipe.image) : asset('placeholder.webp')}
			alt=""
			loading="lazy"
			decoding="async"
			class="aspect-4/3 w-full bg-stone-100 object-cover"
		/>
		<div class="flex flex-1 flex-col gap-2 p-3">
			<h2 class="leading-snug font-semibold break-words hyphens-auto">{recipe.name}</h2>
			<ul class="flex flex-wrap gap-1">
				{#each recipe.tags as tag (tag)}
					<li class="chip bg-stone-100 text-stone-600">{tag}</li>
				{/each}
			</ul>
		</div>
	</a>

	{#if onfavorite}
		<button type="button" class="absolute top-2 left-2 flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/90 text-xl leading-none text-accent-600 shadow hover:bg-white disabled:cursor-default disabled:opacity-60" aria-label="Favorite {recipe.name}" aria-pressed={!!recipe.favorite} title={recipe.favorite ? 'Remove from favorites' : 'Add to favorites'} disabled={saving} onclick={onfavorite}>{recipe.favorite ? '★' : '☆'}</button>
	{:else if recipe.favorite}
		<span role="img" aria-label="Favorite" class="absolute top-2 left-2 flex size-8 items-center justify-center rounded-full bg-white/90 text-xl leading-none text-accent-600 shadow">★</span>
	{/if}

	{#if onedit && ondelete}
		<div
			class="absolute top-2 right-2"
			onfocusout={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) menuOpen = false;
			}}
		>
			<button type="button" class="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/90 font-bold shadow hover:bg-white" aria-label="Actions for {recipe.name}" aria-expanded={menuOpen} onclick={(event) => { event.currentTarget.focus(); menuOpen = !menuOpen; }}>⋯</button>
			{#if menuOpen}
				<div class="absolute right-0 z-10 mt-1 w-40 rounded-lg border border-stone-200 bg-white py-1 text-sm shadow-lg">
					<button type="button" class="block w-full cursor-pointer px-3 py-2 text-left hover:bg-stone-100" onclick={() => choose(onedit)}>Edit</button>
					{#if onconvert && !recipe.hasPage}
						<button type="button" class="block w-full cursor-pointer px-3 py-2 text-left hover:bg-stone-100" onclick={() => choose(onconvert)}>Convert to Page</button>
					{/if}
					<button type="button" class="block w-full cursor-pointer px-3 py-2 text-left text-red-600 hover:bg-stone-100" onclick={() => choose(ondelete)}>Delete</button>
				</div>
			{/if}
		</div>
	{/if}
</article>
