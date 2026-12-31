<script lang="ts">
	import type { Snippet } from 'svelte';
	import '../app.css';

	let { children }: { children: Snippet } = $props();
</script>

<div class="min-h-screen bg-stone-50 text-stone-900">
	<div class="px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))]">
		{@render children()}
	</div>
</div>
