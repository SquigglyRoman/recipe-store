<script lang="ts">
	import { asset } from '$app/paths';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { shrinkImage } from '../images';
	import { CATEGORIES, cleanTags, type Recipe } from '../models';
	import { loadText, readAgain } from '../pageStore';
	import { addRecipe, updateRecipe, type SaveResult } from '../recipeStore';
	import { fileUrl } from '../urls';
	import CarbKitchenFields from './CarbKitchenFields.svelte';
	import Modal from './Modal.svelte';

	const SUGGESTED_TAGS = ['Vegan', 'Süß', 'Nudeln', 'Schnell'];

	let {
		token,
		recipe,
		onclose,
		onsaved,
		onassistant,
		onreading
	}: {
		token: string;
		/** Absent when adding a new recipe. */
		recipe?: Recipe;
		onclose: () => void;
		onsaved: (result: SaveResult) => void;
		/** Adding: switch to the AI assistant. */
		onassistant?: () => void;
		/** Editing: the AI assistant was started on the recipe's PDF. */
		onreading?: (started: boolean) => void;
	} = $props();

	// The form starts from the recipe as it was when the dialog opened.
	const initial = untrack(() => recipe);
	let name = $state(initial?.name ?? '');
	let tags = $state(initial?.tags.join(', ') ?? '');
	let categories = $state([...(initial?.categories ?? [])]);
	let carbs = $state([...(initial?.carbs ?? [])]);
	let kitchens = $state([...(initial?.kitchens ?? [])]);
	let pdf = $state<File>();
	let image = $state<File>();
	let preview = $state(
		initial?.image ? fileUrl(initial.id, initial.image) : asset('placeholder.webp')
	);
	let processingImage = $state(false);
	let saving = $state(false);
	let error = $state('');
	let objectUrl: string | undefined;
	/** Undefined until loaded, which leaves the stored text alone. */
	let text = $state<string | undefined>(initial ? undefined : '');
	let starting = $state(false);

	onMount(async () => {
		if (!initial) return;
		try {
			text = await loadText(token, initial.id);
		} catch (cause) {
			console.error(cause);
		}
	});

	async function tryAssistant() {
		if (!recipe) return onassistant?.();
		starting = true;
		error = '';
		try {
			onreading?.((await readAgain(token, recipe)).started);
		} catch (cause) {
			console.error(cause);
			error = 'Something went wrong, please try again later.';
			starting = false;
		}
	}

	onDestroy(() => objectUrl && URL.revokeObjectURL(objectUrl));

	const parsedTags = $derived(cleanTags(tags.split(',')));

	function addTag(tag: string) {
		tags = cleanTags([...parsedTags, tag]).join(', ');
	}

	async function selectImage(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		if (!file) return;
		processingImage = true;
		error = '';
		try {
			image = await shrinkImage(file);
			if (objectUrl) URL.revokeObjectURL(objectUrl);
			preview = objectUrl = URL.createObjectURL(image);
		} catch {
			error = 'This picture could not be read. Please choose a JPEG, PNG or WebP file.';
		}
		processingImage = false;
	}

	/** The file name is usually the recipe's title. */
	function selectPdf(file: File | undefined) {
		pdf = file;
		if (file && !name.trim()) name = file.name.replace(/\.pdf$/i, '');
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim() || !parsedTags.length || !categories.length) {
			error = 'Please provide a name, at least one meal and at least one tag.';
			return;
		}
		saving = true;
		error = '';
		try {
			const input = { name, tags: parsedTags, categories, carbs, kitchens, text };
			const files = { pdf, image };
			onsaved(
				recipe
					? await updateRecipe(token, recipe.id, input, files)
					: await addRecipe(token, input, files)
			);
		} catch (cause) {
			console.error(cause);
			error = 'Something went wrong, please try again later.';
			saving = false;
		}
	}
</script>

<Modal title={recipe ? 'Edit recipe' : 'Add new recipe'} {onclose}>
	<form onsubmit={submit} class="flex flex-col gap-4">
		<div>
			<span class="mb-1 block text-sm font-medium">Thumbnail</span>
			<div class="flex w-48 flex-col gap-2">
				<img src={preview} alt="Recipe thumbnail" class="rounded-lg" />
				<label class="btn btn-secondary focus-within:ring-2 focus-within:ring-accent-400">
					{processingImage ? 'Processing…' : 'Select image'}
					<input type="file" accept="image/*" class="sr-only" onchange={selectImage} />
				</label>
			</div>
		</div>
		<label class="block text-sm font-medium">
			Name
			<input class="field mt-1 text-base font-normal" required bind:value={name} />
		</label>
		<fieldset>
			<legend class="mb-2 text-sm font-medium">Meal (at least one)</legend>
			<div class="flex flex-wrap gap-x-4 gap-y-2">
				{#each CATEGORIES as category (category)}
					<label class="flex items-center gap-2 text-sm capitalize">
						<input type="checkbox" class="size-4 accent-accent-600" value={category} bind:group={categories} />
						{category}
					</label>
				{/each}
			</div>
		</fieldset>
		<CarbKitchenFields bind:carbs bind:kitchens />
		<div>
			<label class="block text-sm font-medium" for="tags">Tags</label>
			<div class="my-2 flex flex-wrap gap-1">
				{#each SUGGESTED_TAGS as tag (tag)}
					<button type="button" class="chip cursor-pointer bg-accent-100 text-accent-800 hover:bg-accent-200" onclick={() => addTag(tag)}>{tag}</button>
				{/each}
			</div>
			<input id="tags" class="field" required placeholder="Separated by commas" bind:value={tags} />
		</div>
		<label class="block text-sm font-medium">
			PDF
			<input class="field mt-1 text-sm font-normal file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-1 file:text-sm file:font-medium" type="file" accept="application/pdf" required={!recipe} onchange={(event) => selectPdf(event.currentTarget.files?.[0])} />
		</label>
		{#if text !== undefined}
			<label class="block text-sm font-medium">
				Text <span class="font-normal text-stone-500">(optional, searched once the recipe has a page)</span>
				<textarea class="field mt-1 font-normal" rows="4" placeholder="Ingredients, for example" bind:value={text}></textarea>
			</label>
		{/if}
		{#if error}<p role="alert" class="text-sm text-red-600">{error}</p>{/if}
		<div class="flex gap-2">
			<button type="button" class="btn btn-secondary" onclick={onclose}>Close</button>
			<button class="btn btn-primary" disabled={saving || processingImage}>{saving ? 'Saving…' : 'Save'}</button>
		</div>
	</form>
	<div class="mt-4 border-t border-stone-200 pt-4 text-center">
		<button type="button" class="btn btn-secondary" disabled={starting} onclick={tryAssistant}>
			{starting ? 'Starting…' : 'Try out the AI assistant'}
			<span class="chip bg-accent-200">New</span>
		</button>
	</div>
</Modal>
