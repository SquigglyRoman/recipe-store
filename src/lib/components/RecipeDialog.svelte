<script lang="ts">
	import { asset } from '$app/paths';
	import { onDestroy, untrack } from 'svelte';
	import { shrinkImage } from '../images';
	import { CATEGORIES, cleanTags, type Recipe } from '../models';
	import { addRecipe, updateRecipe, type SaveResult } from '../recipeStore';
	import { fileUrl } from '../urls';
	import Modal from './Modal.svelte';

	const SUGGESTED_TAGS = ['Hauptgang', 'Vegan', 'Süß', 'Nudeln', 'Schnell'];

	let {
		token,
		recipe,
		onclose,
		onsaved
	}: {
		token: string;
		/** Absent when adding a new recipe. */
		recipe?: Recipe;
		onclose: () => void;
		onsaved: (result: SaveResult) => void;
	} = $props();

	// The form starts from the recipe as it was when the dialog opened.
	const initial = untrack(() => recipe);
	let name = $state(initial?.name ?? '');
	let tags = $state(initial?.tags.join(', ') ?? '');
	let categories = $state([...(initial?.categories ?? [])]);
	let pdf = $state<File>();
	let image = $state<File>();
	let preview = $state(
		initial?.image ? fileUrl(initial.id, initial.image) : asset('placeholder.webp')
	);
	let processingImage = $state(false);
	let saving = $state(false);
	let error = $state('');
	let objectUrl: string | undefined;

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

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim() || !parsedTags.length || !categories.length) {
			error = 'Please provide a name, at least one meal and at least one tag.';
			return;
		}
		saving = true;
		error = '';
		try {
			const input = { name, tags: parsedTags, categories };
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
				<label class="btn btn-secondary focus-within:ring-2 focus-within:ring-orange-400">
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
						<input type="checkbox" class="size-4 accent-orange-600" value={category} bind:group={categories} />
						{category}
					</label>
				{/each}
			</div>
		</fieldset>
		<div>
			<label class="block text-sm font-medium" for="tags">Tags</label>
			<div class="my-2 flex flex-wrap gap-1">
				{#each SUGGESTED_TAGS as tag (tag)}
					<button type="button" class="chip cursor-pointer bg-orange-100 text-orange-800 hover:bg-orange-200" onclick={() => addTag(tag)}>{tag}</button>
				{/each}
			</div>
			<input id="tags" class="field" required placeholder="Separated by commas" bind:value={tags} />
		</div>
		<label class="block text-sm font-medium">
			Recipe file
			<input class="field mt-1 text-sm font-normal file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-1 file:text-sm file:font-medium" type="file" accept="application/pdf" required={!recipe} onchange={(event) => (pdf = event.currentTarget.files?.[0])} />
		</label>
		{#if error}<p role="alert" class="text-sm text-red-600">{error}</p>{/if}
		<div class="flex gap-2">
			<button type="button" class="btn btn-secondary" onclick={onclose}>Close</button>
			<button class="btn btn-primary" disabled={saving || processingImage}>{saving ? 'Saving…' : 'Save'}</button>
		</div>
	</form>
</Modal>
