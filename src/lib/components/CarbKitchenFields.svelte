<script lang="ts">
	import { CARBS, KITCHENS, type Carb, type Kitchen } from '../models';

	let { carbs = $bindable(), kitchens = $bindable() }: { carbs: Carb[]; kitchens: Kitchen[] } = $props();
</script>

<fieldset>
	<legend class="mb-2 text-sm font-medium">Carbs</legend>
	<div class="flex flex-wrap gap-x-4 gap-y-2">
		{#each CARBS as carb (carb)}
			<label class="flex items-center gap-2 text-sm">
				<input type="checkbox" class="size-4 accent-accent-600" value={carb} bind:group={carbs} />
				{carb}
			</label>
		{/each}
	</div>
</fieldset>
<fieldset>
	<legend class="mb-2 text-sm font-medium">Kitchen</legend>
	<div class="flex flex-wrap gap-x-4 gap-y-2">
		{#each KITCHENS as kitchen (kitchen)}
			<label class="flex items-center gap-2 text-sm">
				<input type="checkbox" class="size-4 accent-accent-600" value={kitchen} bind:group={kitchens} />
				{kitchen}
			</label>
		{/each}
	</div>
</fieldset>
