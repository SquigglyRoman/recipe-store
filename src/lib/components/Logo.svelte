<script lang="ts">
	import { LOGO_DARK, LOGO_LIGHT } from '../logo';

	let { class: className }: { class?: string } = $props();
</script>

<svg viewBox="0 0 1548 1722" role="img" aria-label="Recipe store" class={className}>
	<path style="fill: var(--logo-dark, #2c3749)" d={LOGO_DARK} />
	<path style="fill: var(--logo-light, #37536f)" d={LOGO_LIGHT} />
</svg>
