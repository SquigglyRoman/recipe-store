<script lang="ts">
	import { formatAmount, parseSegments, type Amount, type Scale } from '../amounts';

	let {
		text,
		scale,
		exact
	}: {
		text: string;
		scale: Scale;
		/** An amount to show unrounded: the one the user entered. */
		exact?: Amount | null;
	} = $props();

	const segments = $derived(parseSegments(text));
</script>

{#each segments as segment, i (i)}{#if typeof segment === 'string'}{segment}{:else}<span class="amount">{formatAmount(segment, { ...scale, exact: segment.written.join() === exact?.written.join() && segment.unit === exact?.unit })}</span>{/if}{/each}
