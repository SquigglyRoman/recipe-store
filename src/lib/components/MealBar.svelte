<script lang="ts">
	import { CATEGORIES, type Category } from '../models';

	let {
		selected = $bindable(),
		counts
	}: {
		/** Absent means all meals. */
		selected?: Category;
		counts: Record<Category | 'all', number>;
	} = $props();

	const ICONS = { all: '🍽️', breakfast: '🥐', lunch: '🥪', dinner: '🍲', dessert: '🍰' };
	const options = [undefined, ...CATEGORIES];
</script>

<nav aria-label="Meal" class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-300 bg-white pb-[env(safe-area-inset-bottom)]">
	<div class="mx-auto flex max-w-xl">
		{#each options as category (category ?? 'all')}
			{const key = $derived(category ?? 'all')}
			<button
				type="button"
				aria-pressed={selected === category}
				class={['min-w-0 flex-1 cursor-pointer py-2 text-xs', selected === category ? 'bg-accent-50 font-semibold text-accent-600' : 'text-stone-500 hover:bg-stone-100']}
				onclick={() => (selected = category)}
			>
				<span class="block text-xl" aria-hidden="true">{ICONS[key]}</span>
				<span class="capitalize">{key}</span>
				<span class="text-[0.65rem] opacity-70">{counts[key]}</span>
			</button>
		{/each}
	</div>
</nav>
