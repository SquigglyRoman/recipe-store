<script lang="ts">
	import { asset } from '$app/paths';
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { measure, parseNumber, scalableAmount, stepFactor, unitLabel, writtenSystem, yieldLabel, type Scale, type System } from '../amounts';
	import type { Recipe } from '../models';
	import { pageLines, type RecipePage } from '../recipePage';
	import { fileUrl } from '../urls';
	import AmountText from './AmountText.svelte';
	import SourceButton from './SourceButton.svelte';

	let { recipe, page }: { recipe: Recipe; page: RecipePage } = $props();

	/** How long steps stay marked as done on this device. */
	const DONE_HOURS = 6;

	let factor = $state(1);
	let system = $state<System>(null);
	/** The ingredient scaled from, as "group-item". */
	let anchor = $state<string>();
	let editing = $state<string>();
	let draft = $state('');
	let tab = $state<'ingredients' | 'steps'>('ingredients');
	const done = new SvelteSet<string>();
	/** Marked on the switch: the chosen system, or else the one the source is written in. */
	const marked = $derived(system ?? writtenSystem(pageLines(page), page.language));

	const scale = $derived<Scale>({ factor, system, language: page.language });
	const stepKey = (index: number) => `${index}:${page.steps[index].title}`;
	const doneCount = $derived(page.steps.filter((_, i) => done.has(stepKey(i))).length);

	const storageKey = () => `done:${recipe.id}`;

	onMount(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(storageKey()) ?? 'null');
			if (saved?.until > Date.now()) for (const key of saved.done) done.add(key);
		} catch (error) {
			console.error(error);
		}
	});

	function toggleDone(index: number) {
		const key = stepKey(index);
		if (!done.delete(key)) done.add(key);
		localStorage.setItem(storageKey(), JSON.stringify({ done: [...done], until: Date.now() + DONE_HOURS * 3600e3 }));
	}

	function rescale(next: number) {
		factor = next;
		anchor = editing = undefined;
	}

	/** The amount in the unit shown now, at the original yield. */
	function original(line: string) {
		const amount = scalableAmount(line)!;
		const { values, unit } = measure(amount, scale);
		return { value: values.reduce((sum, v) => sum + v, 0) / values.length / factor, unit, amount };
	}

	function edit(id: string, line: string) {
		editing = id;
		draft = String(Math.round(original(line).value * factor * 100) / 100);
	}

	function apply(event: SubmitEvent, id: string, line: string) {
		event.preventDefault();
		const value = parseNumber(draft);
		if (value > 0 && Number.isFinite(value)) {
			factor = value / original(line).value;
			anchor = id;
		}
		editing = undefined;
	}

	function changeSystem(next: System) {
		system = system === next ? null : next;
		editing = undefined;
	}
</script>

<div class="flex items-start justify-between gap-4">
	<div class="flex min-w-0 flex-col gap-1.5">
		<h1 class="text-2xl leading-tight font-bold break-words hyphens-auto sm:text-3xl" lang={page.language}>{recipe.name}</h1>
		{#if page.meta}<p class="text-sm text-stone-600" lang={page.language}>{page.meta.join(' · ')}</p>{/if}
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
			<SourceButton url={fileUrl(recipe.id, recipe.pdf)} pdf label="Original PDF" />
			{#if recipe.url && /^https?:/i.test(recipe.url)}
				<a class="text-accent-800 underline" href={recipe.url} target="_blank" rel="noopener noreferrer">Original page ↗</a>
			{/if}
		</div>
	</div>
	{#if recipe.image}
		<img src={fileUrl(recipe.id, recipe.image)} alt="" class="aspect-square w-[28%] max-w-52 shrink-0 rounded-2xl object-cover" onerror={(event) => (event.currentTarget as HTMLImageElement).setAttribute('src', asset('placeholder.webp'))} />
	{/if}
</div>

<div class="flex flex-wrap items-center justify-between gap-3 border-y border-accent-200 py-2.5">
	<div class="flex items-center gap-2">
		<button type="button" class="btn btn-secondary size-11 !p-0 !text-xl" aria-label="Less" onclick={() => rescale(stepFactor(factor, page.yield, -1))}>−</button>
		<!-- Reset sits under the yield, inside its box, so nothing moves when it appears. -->
		<div class="relative flex min-h-11 w-28 flex-col items-center justify-center text-center leading-tight">
			<span class="font-bold" aria-live="polite">{yieldLabel(factor, page.yield, !!anchor)}</span>
			{#if factor !== 1}
				<!-- The after: layer makes the whole box the tap target. -->
				<button type="button" class="cursor-pointer text-xs font-semibold text-accent-800 after:absolute after:inset-0" onclick={() => rescale(1)}>Reset</button>
			{/if}
		</div>
		<button type="button" class="btn btn-secondary size-11 !p-0 !text-xl" aria-label="More" onclick={() => rescale(stepFactor(factor, page.yield, 1))}>+</button>
	</div>
	<div class="flex overflow-hidden rounded-lg border border-stone-300">
		{#each [['metric', 'Metric'], ['imperial', 'Imperial']] as const as [value, label] (value)}
			<button type="button" aria-pressed={marked === value} class={['min-h-11 cursor-pointer px-3.5 text-sm font-semibold', marked === value ? 'bg-accent-600 text-accent-contrast' : 'bg-white']} onclick={() => changeSystem(value)}>{label}</button>
		{/each}
	</div>
</div>

<div class="flex border-b border-accent-200 md:hidden">
	{#each [['ingredients', 'Ingredients'], ['steps', 'Steps']] as const as [value, label] (value)}
		<button type="button" aria-pressed={tab === value} class={['h-12 flex-1 cursor-pointer border-b-[3px] font-semibold', tab === value ? 'border-accent-600' : 'border-transparent text-stone-500']} onclick={() => (tab = value)}>{label}</button>
	{/each}
</div>

<div class="grid items-start gap-8 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
	<section aria-label="Ingredients" class={['flex-col gap-4 md:flex', tab === 'ingredients' ? 'flex' : 'hidden']}>
		<p class="text-xs text-stone-600">Tap an ingredient to scale from the amount you have</p>
		{#each page.ingredients as group, g (g)}
			<div>
				{#if group.title}<h2 class="text-sm font-bold" lang={page.language}>{group.title}</h2>{/if}
				<ul>
					{#each group.items as line, i (i)}
						{const id = `${g}-${i}`}
						{const amount = $derived(scalableAmount(line))}
						<li class={['border-b border-accent-200', (editing === id || anchor === id) && 'bg-accent-100']}>
							{#if editing === id}
								{const unit = $derived(original(line).unit)}
								<div class="flex flex-col gap-2 px-1.5 py-2.5">
									<span lang={page.language}><AmountText text={line} {scale} /></span>
									<form class="flex flex-wrap items-center gap-2" onsubmit={(event) => apply(event, id, line)}>
										<label class="flex items-center gap-1.5 text-sm">
											I have
											<input class="field !w-20 text-base" inputmode="decimal" bind:value={draft} onkeydown={(event) => event.key === 'Escape' && (editing = undefined)} {@attach (input: HTMLInputElement) => input.select()} />
											{unitLabel(unit, parseNumber(draft), page.language)}
										</label>
										<button class="btn btn-primary">Scale</button>
										<button type="button" class="min-h-10 cursor-pointer text-sm text-stone-600" onclick={() => (editing = undefined)}>Cancel</button>
									</form>
								</div>
							{:else if amount}
								<button type="button" class="block w-full cursor-pointer px-1.5 py-2.5 text-left" onclick={() => edit(id, line)}>
									<span lang={page.language}><AmountText text={line} {scale} exact={anchor === id ? amount : null} /></span>
									{#if anchor === id}<span class="block text-xs text-stone-600">Everything is scaled from this</span>{/if}
								</button>
							{:else}
								<div class="px-1.5 py-2.5" lang={page.language}><AmountText text={line} {scale} /></div>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</section>

	<section aria-label="Steps" class={['flex-col gap-3 md:flex', tab === 'steps' ? 'flex' : 'hidden']}>
		<p class="text-xs text-stone-600">{doneCount} of {page.steps.length} done</p>
		{#each page.steps as step, i (i)}
			{const finished = $derived(done.has(stepKey(i)))}
			<button type="button" aria-pressed={finished} class={['flex w-full cursor-pointer flex-col gap-2 rounded-2xl border-2 p-4 text-left', finished ? 'border-accent-200 text-stone-500' : 'border-accent-500 bg-white']} onclick={() => toggleDone(i)}>
				<span class="flex justify-between gap-3">
					<span class="font-bold" lang={page.language}>{step.title}</span>
					{#if finished}<span class="text-sm whitespace-nowrap">✓ Done</span>{/if}
				</span>
				{#if !finished}
					{#each step.text as paragraph, p (p)}
						<span class="block text-[1.05rem] leading-relaxed" lang={page.language}><AmountText text={paragraph} {scale} /></span>
					{/each}
				{/if}
			</button>
		{/each}
		{#if page.notes}
			<div class="flex flex-col gap-2 pt-2 text-sm" lang={page.language}>
				{#each page.notes as note, i (i)}<p><AmountText text={note} {scale} /></p>{/each}
			</div>
		{/if}
	</section>
</div>
