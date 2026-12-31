<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } =
		$props();

	function open(dialog: HTMLDialogElement) {
		dialog.showModal();
	}
</script>

<dialog
	{@attach open}
	{onclose}
	onclick={(event) => event.target === event.currentTarget && onclose()}
	aria-label={title}
	class="m-auto max-h-[90vh] w-[min(36rem,calc(100%-2rem))] overflow-y-auto rounded-2xl bg-white p-0 text-stone-900 shadow-xl backdrop:bg-black/50"
>
	<!-- Takes the initial focus, so the close button does not show a focus ring on opening. -->
	<!-- svelte-ignore a11y_autofocus -->
	<div class="p-5 outline-none sm:p-6" tabindex="-1" autofocus>
		<div class="mb-4 flex items-start justify-between gap-4">
			<h2 class="text-lg font-semibold">{title}</h2>
			<button type="button" class="cursor-pointer text-2xl leading-none text-stone-400 hover:text-stone-700" aria-label="Close" onclick={onclose}>×</button>
		</div>
		{@render children()}
	</div>
</dialog>
