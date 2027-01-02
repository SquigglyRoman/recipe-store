<script lang="ts">
	import type { Suggestion } from '../filter';

	let {
		query = $bindable(),
		options,
		onpick,
		onfocus,
		class: className
	}: {
		query: string;
		options: Suggestion[];
		onpick: (suggestion: Suggestion) => void;
		onfocus: () => void;
		class?: string;
	} = $props();

	const KINDS = { carb: 'Carbs', kitchen: 'Kitchen', meal: 'Meal', tag: 'Tag' };

	let open = $state(false);
	/** The option chosen with the arrow keys, none before they are used. */
	let active = $state(-1);
	const shown = $derived(open ? options : []);

	function pick(suggestion: Suggestion) {
		active = -1;
		onpick(suggestion);
	}

	function keydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			open = true;
			const step = event.key === 'ArrowDown' ? 1 : -1;
			const count = options.length;
			if (count) active = active < 0 && step < 0 ? count - 1 : (active + step + count) % count;
		} else if (event.key === 'Enter') {
			if (shown[active]) pick(shown[active]);
			else open = false;
		} else if (event.key === 'Escape' && shown.length) {
			// The first press only closes the list; the next one clears the field.
			event.preventDefault();
			open = false;
		}
	}
</script>

<div class={['relative', className]}>
	<input class="field" type="search" role="combobox" placeholder="Search recipes..." aria-label="Search recipes" aria-autocomplete="list" aria-expanded={shown.length > 0} aria-controls="search-options" aria-activedescendant={shown[active] ? `search-option-${active}` : undefined} autocomplete="off" bind:value={query} oninput={() => ((open = true), (active = -1))} onfocus={() => ((open = true), onfocus())} onblur={() => (open = false)} onkeydown={keydown} />
	<ul id="search-options" role="listbox" aria-label="Filters" class={['absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-stone-300 bg-white py-1 shadow-lg', !shown.length && 'hidden']}>
		{#each shown as option, i (`${option.kind} ${option.value}`)}
			<!-- The keys are handled by the input, which keeps the focus. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li id="search-option-{i}" role="option" aria-selected={i === active} class={['flex cursor-pointer justify-between gap-3 px-3 py-2 text-sm hover:bg-stone-100', i === active && 'bg-accent-100']} onpointerdown={(event) => event.preventDefault()} onclick={() => pick(option)}>
				<span><span class="text-stone-500">{KINDS[option.kind]}:</span> <span class={[option.kind === 'meal' && 'capitalize']}>{option.value}</span></span>
				<span class="text-stone-500">{option.count}</span>
			</li>
		{/each}
	</ul>
</div>
