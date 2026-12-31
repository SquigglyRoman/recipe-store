<script lang="ts">
	import { readSource } from '../pageStore';
	import Modal from './Modal.svelte';

	let {
		token,
		onclose,
		onback,
		onstarted
	}: {
		token: string;
		onclose: () => void;
		onback: () => void;
		/** `started` is false if the draft was saved but the Action could not be triggered. */
		onstarted: (started: boolean) => void;
	} = $props();

	let url = $state('');
	let pdf = $state<File>();
	let sending = $state(false);
	let error = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		let link = url.trim();
		if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
		if (!link === !pdf) {
			error = 'Please give either a link or a PDF.';
			return;
		}
		sending = true;
		error = '';
		try {
			const source = pdf ? { kind: 'pdf' as const, pdf } : { kind: 'url' as const, url: link };
			onstarted((await readSource(token, source)).started);
		} catch (cause) {
			console.error(cause);
			error = 'Something went wrong, please try again later.';
			sending = false;
		}
	}
</script>

<Modal title="AI assistant" {onclose}>
	<form onsubmit={submit} class="flex flex-col gap-4">
		<button type="button" class="cursor-pointer self-start text-sm text-stone-500" onclick={onback}>← Back</button>
		<label class="block text-sm font-medium">
			Link to the recipe
			<input class="field mt-1 text-base font-normal" placeholder="https://…" inputmode="url" bind:value={url} />
		</label>
		<p class="text-center text-sm text-stone-500">or</p>
		<label class="block text-sm font-medium">
			PDF
			<input class="field mt-1 text-sm font-normal file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-1 file:text-sm file:font-medium" type="file" accept="application/pdf" onchange={(event) => (pdf = event.currentTarget.files?.[0])} />
		</label>
		<p class="text-sm text-stone-500">Title, picture, ingredients and steps are filled in for you. You check them before anything is saved.</p>
		{#if error}<p role="alert" class="text-sm text-red-600">{error}</p>{/if}
		<button class="btn btn-primary self-end" disabled={sending}>{sending ? 'Sending…' : 'Read recipe'}</button>
	</form>
</Modal>
