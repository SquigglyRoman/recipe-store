<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import '../app.css';
	import { applyAccent, storedAccent } from '../lib/accent';

	let { children }: { children: Snippet } = $props();

	onMount(() => applyAccent(storedAccent()));
</script>

<div class="min-h-screen bg-stone-50 text-stone-900">
	<div class="px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))]">
		{@render children()}
	</div>
</div>
