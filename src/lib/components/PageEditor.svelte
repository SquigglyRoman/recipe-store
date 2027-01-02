<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { onDestroy, untrack } from 'svelte';
	import { shrinkImage } from '../images';
	import { CATEGORIES, cleanTags, type Carb, type Category, type Kitchen } from '../models';
	import { toForm, toPage } from '../pageForm';
	import type { PageInput } from '../pageStore';
	import { LANGUAGES, pageProblems, type Flag, type RecipePage } from '../recipePage';
	import { draftFileUrl } from '../urls';
	import CarbKitchenFields from './CarbKitchenFields.svelte';
	import AmountText from './AmountText.svelte';
	import ListButtons from './ListButtons.svelte';

	let {
		initial,
		currentPicture,
		draft,
		saveLabel = 'Save',
		onsave,
		oncancel,
		cancelLabel = 'Cancel'
	}: {
		initial: { name: string; tags: string[]; categories: Category[]; carbs: Carb[]; kitchens: Kitchen[]; page: RecipePage };
		/** Address of the recipe's picture, if it has one. */
		currentPicture?: string;
		/** When reviewing a draft: what the reading found. */
		draft?: { id: string; flags: Flag[]; images: string[]; image?: string };
		saveLabel?: string;
		cancelLabel?: string;
		/** Rejects if saving failed. */
		onsave: (input: PageInput) => Promise<void>;
		oncancel: () => void;
	} = $props();

	// The form starts from what the editor was opened with.
	const start = untrack(() => ({ initial, draft, currentPicture }));
	const form = $state(toForm(start.initial.page, start.initial));
	let flags = $state.raw(start.draft?.flags ?? []);
	/** See `PageInput.picture`. A new recipe starts with the picture the reading picked. */
	let picture = $state.raw<File | string | null | undefined>(
		start.currentPicture ? undefined : (start.draft?.image ?? null)
	);
	let upload = $state.raw<string>();
	let tab = $state<'ingredients' | 'steps'>('ingredients');
	let saving = $state(false);
	let saved = false;
	let error = $state('');

	const snapshot = () => JSON.stringify(form);
	const unchanged = snapshot();
	const dirty = () => !saved && (snapshot() !== unchanged || picture instanceof File);

	beforeNavigate((navigation) => {
		if (!dirty()) return;
		// Leaving the site asks through the browser itself.
		if (navigation.type === 'leave' || !confirm('Leave without saving your changes?')) navigation.cancel();
	});
	onDestroy(() => upload && URL.revokeObjectURL(upload));

	const flagged = (text: string) =>
		flags.some((flag) => flag.quote && text && (text.includes(flag.quote) || flag.quote === text));
	const preview = (text: string) => text.includes('{');
	const scale = $derived({ factor: 1, system: null, language: form.language });

	async function selectImage(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		if (!file) return;
		error = '';
		try {
			const shrunk = await shrinkImage(file);
			if (upload) URL.revokeObjectURL(upload);
			upload = URL.createObjectURL(shrunk);
			picture = shrunk;
		} catch {
			error = 'This picture could not be read. Please choose a JPEG, PNG or WebP file.';
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const tags = cleanTags(form.tags.split(','));
		const page = toPage(form);
		if (!form.name.trim() || !form.categories.length) {
			error = 'Please provide a title and at least one meal.';
			return;
		}
		// Without a word for the pieces, the yield would be dropped silently.
		if (form.yieldAmount.trim() && !form.yieldUnit.trim()) {
			error = 'Please say what the pieces are called, for example Stück.';
			return;
		}
		const problems = pageProblems(page);
		if (problems.length) {
			error = `Please correct: ${problems.join('; ')}`;
			return;
		}
		saving = true;
		error = '';
		try {
			saved = true;
			const { name, categories, carbs, kitchens } = form;
			await onsave({ name, tags, categories, carbs, kitchens, page, picture });
		} catch (cause) {
			console.error(cause);
			saved = false;
			error = 'Saving failed, please try again.';
		}
		saving = false;
	}

	const column = (name: typeof tab) => (tab === name ? 'block' : 'hidden md:block');
</script>

{#snippet thumbnail(src: string, value: File | string | undefined, label: string)}
	<button type="button" aria-label={label} aria-pressed={picture === value} class={['cursor-pointer overflow-hidden rounded-lg border-4', picture === value ? 'border-accent-600' : 'border-transparent']} onclick={() => (picture = value)}>
		<img {src} alt="" class="h-20 w-28 object-cover" />
	</button>
{/snippet}

<form onsubmit={submit} class="flex flex-col gap-4">
	{#if flags.length}
		<div class="rounded-xl border-2 border-amber-500 bg-white p-3 text-sm">
			<h2 class="mb-1 font-bold">{flags.length === 1 ? '1 thing' : `${flags.length} things`} to check</h2>
			<ul class="flex flex-col gap-2">
				{#each flags as flag, i (i)}
					<li class="flex items-start justify-between gap-3">
						<span>
							{flag.message}
							{#if flag.quote}<span class="block text-stone-500">“<AmountText text={flag.quote} {scale} />”</span>{/if}
						</span>
						<button type="button" class="btn btn-secondary !px-2 !py-1 whitespace-nowrap" onclick={() => (flags = flags.filter((other) => other !== flag))}>Looks right</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	<label class="block text-sm font-medium">
		Title
		<input class="field mt-1 text-lg font-bold" required bind:value={form.name} />
	</label>

	<fieldset class="flex flex-col gap-2">
		<legend class="mb-1 text-sm font-medium">Picture</legend>
		<div class="flex flex-wrap items-center gap-2">
			{#if currentPicture}{@render thumbnail(currentPicture, undefined, 'Keep the current picture')}{/if}
			<!-- Pictures from the source are only for a recipe without one of its own. -->
			{#if !currentPicture}
				{#each draft?.images ?? [] as name (name)}
					{@render thumbnail(draftFileUrl(draft!.id, name), name, 'Use this picture from the source')}
				{/each}
			{/if}
			{#if upload && picture instanceof File}{@render thumbnail(upload, picture, 'Uploaded picture')}{/if}
			<button type="button" aria-pressed={picture === null} class={['btn btn-secondary h-20 w-28', picture === null && '!border-accent-600']} onclick={() => (picture = null)}>No picture</button>
			<label class="btn btn-secondary h-20 w-28 focus-within:ring-2 focus-within:ring-accent-400">
				+ Upload
				<input type="file" accept="image/*" class="sr-only" onchange={selectImage} />
			</label>
		</div>
	</fieldset>

	<fieldset>
		<legend class="mb-2 text-sm font-medium">Meal (at least one)</legend>
		<div class="flex flex-wrap gap-x-4 gap-y-2">
			{#each CATEGORIES as category (category)}
				<label class="flex items-center gap-2 text-sm capitalize">
					<input type="checkbox" class="size-4 accent-accent-600" value={category} bind:group={form.categories} />
					{category}
				</label>
			{/each}
		</div>
	</fieldset>

	<CarbKitchenFields bind:carbs={form.carbs} bind:kitchens={form.kitchens} />

	<label class="block text-sm font-medium">
		Tags
		<input class="field mt-1 font-normal" placeholder="Separated by commas" bind:value={form.tags} />
	</label>

	<fieldset>
		<legend class="mb-1 text-sm font-medium">Yield</legend>
		<div class="flex flex-wrap items-center gap-2 text-sm">
			<input class="field !w-20" inputmode="decimal" aria-label="Yield from" placeholder="from" bind:value={form.yieldAmount} />
			<input class="field !w-32" inputmode="decimal" aria-label="Yield to (optional)" placeholder="to (optional)" bind:value={form.yieldMax} />
			<select class="field !w-auto" aria-label="Yield counts" bind:value={() => (form.yieldUnit === 'servings' ? 'servings' : 'pieces'), (kind) => (form.yieldUnit = kind === 'servings' ? 'servings' : '')}>
				<option value="servings">servings</option>
				<option value="pieces">pieces</option>
			</select>
			{#if form.yieldUnit !== 'servings'}
				<input class="field !w-36" aria-label="Name of the pieces" placeholder="e.g. Stück" lang={form.language} bind:value={form.yieldUnit} />
			{/if}
		</div>
	</fieldset>

	<label class="self-start text-sm font-medium">
		Recipe language
		<select class="field mt-1 block" bind:value={form.language}>
			{#each LANGUAGES as language (language)}<option value={language}>{language}</option>{/each}
		</select>
	</label>

	<label class="block text-sm font-medium">
		Facts, one per line
		<textarea class="field mt-1 font-normal [field-sizing:content]" rows="2" lang={form.language} bind:value={form.meta}></textarea>
	</label>

	<p class="text-xs text-stone-600">
		Valid units: g kg ml l tsp tbsp cup oz lb °C °F cm in
	</p>

	<div class="flex border-b border-accent-200 md:hidden">
		{#each [['ingredients', 'Ingredients'], ['steps', 'Steps']] as const as [value, label] (value)}
			<button type="button" aria-pressed={tab === value} class={['h-12 flex-1 cursor-pointer border-b-[3px] font-semibold', tab === value ? 'border-accent-600' : 'border-transparent text-stone-500']} onclick={() => (tab = value)}>{label}</button>
		{/each}
	</div>

	<div class="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
		<section class={column('ingredients')}>
			<h2 class="mb-2 text-xs font-bold tracking-wider text-stone-500 uppercase">Ingredients</h2>
			{#each form.groups as group, g (group)}
				<div class="mb-4 flex flex-col gap-1.5">
					<div class="flex items-center gap-1">
						<input class="field text-sm font-bold" aria-label="Group title" placeholder="Group title (optional)" lang={form.language} bind:value={group.title} />
						<ListButtons list={form.groups} index={g} name="group" />
					</div>
					{#each group.items as item, i (i)}
						<div>
							<div class="flex items-center gap-1">
								<input class={['field text-sm', flagged(item) && '!border-2 !border-amber-500']} aria-label="Ingredient" lang={form.language} bind:value={group.items[i]} />
								<ListButtons list={group.items} index={i} name="ingredient" />
							</div>
							{#if preview(item)}<p class="px-1 pt-0.5 text-xs text-stone-600"><AmountText text={item} {scale} /></p>{/if}
						</div>
					{/each}
					<button type="button" class="self-start text-sm font-medium text-accent-800" onclick={() => group.items.push('')}>+ Ingredient</button>
				</div>
			{/each}
			<button type="button" class="btn btn-secondary" onclick={() => form.groups.push({ title: '', items: [''] })}>+ Group</button>
		</section>

		<section class={column('steps')}>
			<h2 class="mb-2 text-xs font-bold tracking-wider text-stone-500 uppercase">Steps</h2>
			{#each form.steps as step, i (step)}
				<div class={['mb-3 flex flex-col gap-2 rounded-2xl border bg-white p-3', flags.some((f) => f.quote && step.text.includes(f.quote)) ? 'border-2 border-amber-500' : 'border-stone-300']}>
					<div class="flex items-center gap-1">
						<input class="field font-bold" aria-label="Step title" lang={form.language} bind:value={step.title} />
						<ListButtons list={form.steps} index={i} name="step" />
					</div>
					<textarea class="field min-h-20 [field-sizing:content]" aria-label="Step text" rows="3" lang={form.language} bind:value={step.text}></textarea>
					{#if preview(step.text)}<p class="text-sm whitespace-pre-line text-stone-600"><AmountText text={step.text} {scale} /></p>{/if}
				</div>
			{/each}
			<button type="button" class="btn btn-secondary" onclick={() => form.steps.push({ title: '', text: '' })}>+ Step</button>
			<label class="mt-4 block text-sm font-medium">
				Notes
				<textarea class="field mt-1 font-normal [field-sizing:content]" rows="2" lang={form.language} bind:value={form.notes}></textarea>
			</label>
		</section>
	</div>

	<div class="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-stone-300 bg-white px-4 py-3">
		<button type="button" class="btn btn-secondary" onclick={oncancel}>{cancelLabel}</button>
		{#if error}<p role="alert" class="min-w-0 flex-1 text-sm text-red-600">{error}</p>{/if}
		<button class="btn btn-primary ml-auto" disabled={saving}>{saving ? 'Saving…' : saveLabel}</button>
	</div>
</form>
