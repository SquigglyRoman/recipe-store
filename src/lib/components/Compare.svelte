<script lang="ts">
	// Where a new reading differs from the saved page, the user picks; yours is preselected.
	import { untrack } from 'svelte';
	import { diffPages, KIND_LABELS, mergePages } from '../pageDiff';
	import type { RecipePage } from '../recipePage';
	import AmountText from './AmountText.svelte';

	let {
		yours,
		theirs,
		onapply,
		ondiscard
	}: {
		yours: RecipePage;
		theirs: RecipePage;
		onapply: (page: RecipePage) => void;
		ondiscard: () => void;
	} = $props();

	const hunks = untrack(() => diffPages(yours, theirs));
	const differences = hunks.filter((hunk) => 'yours' in hunk);
	const take = $state(differences.map(() => false));
	const scale = $derived({ factor: 1, system: null, language: yours.language });

	const shown = (line: { kind: string; text: string }) =>
		line.kind === 'yield' ? line.text.split('|').filter(Boolean).join(' ') : line.text || '(no title)';
</script>

<p class="text-sm text-stone-600">
	{#if differences.length}
		{differences.length === 1 ? '1 difference' : `${differences.length} differences`}. Your version stays unless you pick the new one.
	{:else}
		The new reading is identical to your page.
	{/if}
</p>

{#each differences as hunk, i (i)}
	<fieldset class="grid gap-2 sm:grid-cols-2">
		<legend class="sr-only">Difference {i + 1}</legend>
		{#each [['Yours', hunk.yours, false], ['New reading', hunk.theirs, true]] as const as [label, lines, value] (label)}
			<label class={['flex cursor-pointer flex-col gap-1 rounded-xl border-2 bg-white p-3', take[i] === value ? 'border-accent-600' : 'border-stone-200']}>
				<span class="flex items-center gap-2 text-sm text-stone-500">
					<input type="radio" class="accent-accent-600" name="difference-{i}" checked={take[i] === value} onchange={() => (take[i] = value)} />
					{label}
				</span>
				{#each lines as line, l (l)}
					<span lang={yours.language}><span class="text-xs text-stone-500" lang="en">{KIND_LABELS[line.kind]}: </span><AmountText text={shown(line)} {scale} /></span>
				{:else}
					<span class="text-sm text-stone-500">Nothing here</span>
				{/each}
			</label>
		{/each}
	</fieldset>
{/each}

<div class="flex flex-wrap justify-between gap-3">
	<button type="button" class="btn btn-secondary" onclick={ondiscard}>Throw new reading away</button>
	<button type="button" class="btn btn-primary" onclick={() => onapply(mergePages(hunks, take, yours.language))}>{differences.length ? 'Apply choices' : 'Continue'}</button>
</div>
