<script lang="ts">
	import type { Recipe } from '../models';
	import { readAgain, readSource } from '../pageStore';
	import Modal from './Modal.svelte';

	let {
		token,
		recipe,
		onclose,
		onback,
		onstarted
	}: {
		token: string;
		/** Read this recipe's PDF, instead of asking for a link or a PDF. */
		recipe?: Recipe;
		onclose: () => void;
		onback?: () => void;
		/** `started` is false if the draft was saved but the Action could not be triggered. */
		onstarted: (started: boolean) => void;
	} = $props();

	let url = $state('');
	let pdf = $state<File>();
	let instructions = $state('');
	let sending = $state(false);
	let error = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		let link = url.trim();
		if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
		if (!recipe && !link === !pdf) {
			error = 'Please give either a link or a PDF.';
			return;
		}
		sending = true;
		error = '';
		try {
			const extra = instructions.trim() || undefined;
			const reading = recipe
				? readAgain(token, recipe, extra)
				: readSource(token, pdf ? { kind: 'pdf', pdf } : { kind: 'url', url: link }, extra);
			onstarted((await reading).started);
		} catch (cause) {
			console.error(cause);
			error = 'Something went wrong, please try again later.';
			sending = false;
		}
	}
</script>

<Modal title="AI assistant" {onclose}>
	<form onsubmit={submit} class="flex flex-col gap-4">
		{#if onback}
			<button type="button" class="cursor-pointer self-start text-sm text-stone-500" onclick={onback}>← Back</button>
		{/if}
		{#if recipe}
			<p class="text-sm">Reads the PDF of <strong>{recipe.name}</strong>.</p>
		{:else}
			<label class="block text-sm font-medium">
				Link to the recipe
				<input class="field mt-1 text-base font-normal" placeholder="https://…" inputmode="url" bind:value={url} />
			</label>
			<p class="text-center text-sm text-stone-500">or</p>
			<label class="block text-sm font-medium">
				PDF
				<input class="field mt-1 text-sm font-normal file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-1 file:text-sm file:font-medium" type="file" accept="application/pdf" onchange={(event) => (pdf = event.currentTarget.files?.[0])} />
			</label>
		{/if}
		<label class="block text-sm font-medium">
			Instructions <span class="font-normal text-stone-500">(optional)</span>
			<textarea class="field mt-1 text-base font-normal" rows="3" maxlength="2000" placeholder="For example: replace the butter with oil" bind:value={instructions}></textarea>
		</label>
		<p class="text-sm text-stone-500">Title, picture, ingredients and steps are filled in for you. You check them before anything is saved.</p>
		{#if error}<p role="alert" class="text-sm text-red-600">{error}</p>{/if}
		<button class="btn btn-primary self-end" disabled={sending}>{sending ? 'Sending…' : 'Read recipe'}</button>
	</form>
</Modal>
