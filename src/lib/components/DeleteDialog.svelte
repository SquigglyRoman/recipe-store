<script lang="ts">
	import type { Recipe } from '../models';
	import { deleteRecipe, type SaveResult } from '../recipeStore';
	import Modal from './Modal.svelte';

	let {
		token,
		recipe,
		onclose,
		ondeleted
	}: {
		token: string;
		recipe: Recipe;
		onclose: () => void;
		ondeleted: (result: SaveResult) => void;
	} = $props();

	let deleting = $state(false);
	let error = $state('');

	async function confirm() {
		deleting = true;
		error = '';
		try {
			ondeleted(await deleteRecipe(token, recipe));
		} catch (cause) {
			console.error(cause);
			error = 'Something went wrong, please try again later.';
			deleting = false;
		}
	}
</script>

<Modal title="Confirm deletion" {onclose}>
	<p>Are you sure you want to delete recipe "{recipe.name}"?</p>
	{#if error}<p role="alert" class="mt-3 text-sm text-red-600">{error}</p>{/if}
	<div class="mt-5 flex justify-end gap-2">
		<button type="button" class="btn btn-secondary" onclick={onclose}>Cancel</button>
		<button type="button" class="btn btn-danger" disabled={deleting} onclick={confirm}>{deleting ? 'Deleting…' : 'Delete'}</button>
	</div>
</Modal>
