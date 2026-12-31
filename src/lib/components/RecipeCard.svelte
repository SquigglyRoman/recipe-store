<script lang="ts">
	import { asset } from '$app/paths';
	import type { Recipe } from '../models';
	import { fileUrl } from '../urls';

	let {
		recipe,
		onedit,
		ondelete
	}: {
		recipe: Recipe;
		/** Editing actions are only offered when these are given. */
		onedit?: () => void;
		ondelete?: () => void;
	} = $props();

	let menuOpen = $state(false);

	function choose(action?: () => void) {
		menuOpen = false;
		action?.();
	}
</script>

<article class="relative flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm transition-shadow hover:shadow-md">
	<a href={fileUrl(recipe.id, recipe.pdf)} target="_blank" rel="noopener" class="flex flex-1 flex-col">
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

	{#if onedit && ondelete}
		<div
			class="absolute top-2 right-2"
			onfocusout={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) menuOpen = false;
			}}
		>
			<button type="button" class="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/90 font-bold shadow hover:bg-white" aria-label="Actions for {recipe.name}" aria-expanded={menuOpen} onclick={(event) => { event.currentTarget.focus(); menuOpen = !menuOpen; }}>⋯</button>
			{#if menuOpen}
				<div class="absolute right-0 z-10 mt-1 w-32 rounded-lg border border-stone-200 bg-white py-1 text-sm shadow-lg">
					<button type="button" class="block w-full cursor-pointer px-3 py-2 text-left hover:bg-stone-100" onclick={() => choose(onedit)}>Edit</button>
					<button type="button" class="block w-full cursor-pointer px-3 py-2 text-left text-red-600 hover:bg-stone-100" onclick={() => choose(ondelete)}>Delete</button>
				</div>
			{/if}
		</div>
	{/if}
</article>
