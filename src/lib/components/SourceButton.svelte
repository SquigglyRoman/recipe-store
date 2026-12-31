<script lang="ts">
	// Opens the source of a recipe or draft in a new tab.
	let { url, pdf, label = 'Show original source' }: { url: string; pdf: boolean; label?: string } = $props();

	let loading = $state(false);
	let failed = $state(false);

	// GitHub serves PDFs as downloads, so the tab gets a copy typed as PDF.
	async function openPdf() {
		// Opened before loading, or the browser blocks it as a popup.
		const tab = window.open('', '_blank');
		if (tab) tab.opener = null;
		loading = true;
		failed = false;
		try {
			const response = await fetch(url);
			if (!response.ok) throw new Error(`Loading the PDF failed: ${response.status}`);
			const file = new Blob([await response.blob()], { type: 'application/pdf' });
			const address = URL.createObjectURL(file);
			if (tab) tab.location.href = address;
			else window.location.assign(address);
		} catch (cause) {
			console.error(cause);
			tab?.close();
			failed = true;
		}
		loading = false;
	}
</script>

{#snippet content()}
	<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></svg>
	{label}
{/snippet}

<div class="flex flex-wrap items-center gap-3">
	{#if failed}<p role="alert" class="text-sm text-red-600">The source could not be opened.</p>{/if}
	{#if pdf}
		<button type="button" class="btn btn-secondary" disabled={loading} onclick={openPdf}>{@render content()}</button>
	{:else}
		<a class="btn btn-secondary" href={url} target="_blank" rel="noopener noreferrer">{@render content()}</a>
	{/if}
</div>
