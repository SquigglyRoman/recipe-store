<script lang="ts">
	import { LOGO_DARK, LOGO_LIGHT } from '../logo';

	let { class: className }: { class?: string } = $props();
</script>

<svg viewBox="0 0 1548 1722" role="img" aria-label="Recipe store" class={className}>
	<path style="fill: var(--logo-dark, var(--logo-default-dark, #2c3749))" d={LOGO_DARK} />
	<path style="fill: var(--logo-light, var(--logo-default-light, #37536f))" d={LOGO_LIGHT} />
</svg>
