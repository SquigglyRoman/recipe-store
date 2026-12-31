<script lang="ts">
	import type { View } from '../filter';
	import { CATEGORIES } from '../models';

	let {
		selected = $bindable(),
		counts
	}: {
		/** Absent means all recipes. */
		selected?: View;
		counts: Record<View | 'all', number>;
	} = $props();

	const ICONS = { all: '🍽️', favorites: '⭐', breakfast: '🥐', lunch: '🥪', dinner: '🍲', dessert: '🍰' };
	const options = [undefined, 'favorites' as const, ...CATEGORIES];
</script>

<nav aria-label="Meals and favorites" class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-300 bg-white pb-[env(safe-area-inset-bottom)]">
	<div class="mx-auto flex max-w-xl">
		{#each options as view (view ?? 'all')}
			{const key = $derived(view ?? 'all')}
			<button
				type="button"
				aria-pressed={selected === view}
				class={['min-w-0 flex-1 cursor-pointer py-2 text-xs', selected === view ? 'bg-accent-50 font-semibold text-accent-600' : 'text-stone-500 hover:bg-stone-100']}
				onclick={() => (selected = view)}
			>
				<span class="block text-xl" aria-hidden="true">{ICONS[key]}</span>
				<span class="capitalize">{key}</span>
				<span class="block text-[0.65rem] opacity-70">{counts[key]}</span>
			</button>
		{/each}
	</div>
</nav>
