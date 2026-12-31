<script lang="ts" generics="T">
	// Move up, move down and remove, for one entry of a list that is edited in place.
	let { list, index, name }: { list: T[]; index: number; name: string } = $props();

	function move(to: number) {
		const [entry] = list.splice(index, 1);
		list.splice(to, 0, entry);
	}
</script>

<span class="flex shrink-0 text-stone-500">
	<button type="button" class="size-8 cursor-pointer rounded hover:bg-stone-100 disabled:cursor-default disabled:opacity-30" aria-label="Move {name} up" disabled={index === 0} onclick={() => move(index - 1)}>↑</button>
	<button type="button" class="size-8 cursor-pointer rounded hover:bg-stone-100 disabled:cursor-default disabled:opacity-30" aria-label="Move {name} down" disabled={index === list.length - 1} onclick={() => move(index + 1)}>↓</button>
	<button type="button" class="size-8 cursor-pointer rounded hover:bg-stone-100" aria-label="Remove {name}" onclick={() => list.splice(index, 1)}>✕</button>
</span>
