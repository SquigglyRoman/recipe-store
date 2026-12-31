<script lang="ts">
	import { canEdit } from '../github';
	import { saveToken } from '../token';
	import Modal from './Modal.svelte';

	let { onclose, onlogin }: { onclose: () => void; onlogin: (token: string) => void } = $props();

	let value = $state('');
	let checking = $state(false);
	let error = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const token = value.trim();
		checking = true;
		error = '';
		try {
			if (await canEdit(token)) {
				saveToken(token);
				onlogin(token);
			} else {
				error = 'This token is invalid or may not edit the recipes.';
			}
		} catch {
			error = 'Could not reach GitHub. Please try again.';
		}
		checking = false;
	}
</script>

<Modal title="Sign in to edit" {onclose}>
	<form onsubmit={submit} class="flex flex-col gap-3">
		<label class="text-sm font-medium" for="token">GitHub API Token</label>
		<input id="token" class="field" type="password" autocomplete="current-password" required placeholder="Enter your GitHub API token" bind:value />
		<p class="text-sm text-stone-500">Only needed to add, edit or delete recipes. It is stored in this browser.</p>
		{#if error}<p role="alert" class="text-sm text-red-600">{error}</p>{/if}
		<button class="btn btn-primary self-start" disabled={checking}>{checking ? 'Checking…' : 'Sign in'}</button>
	</form>
</Modal>
