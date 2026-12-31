<script lang="ts">
	import { resolve } from '$app/paths';
	import { discardDraft, retryReading, type PendingDraft } from '../pageStore';
	import type { Recipe } from '../models';
	import { draftFileUrl } from '../urls';

	let {
		token,
		drafts,
		recipes,
		now,
		onchanged,
		onadd,
		onassistant,
		onerror
	}: {
		token: string;
		drafts: PendingDraft[];
		recipes: Recipe[];
		now: number;
		/** Reload the drafts. */
		onchanged: () => Promise<void>;
		onadd: () => void;
		onassistant: () => void;
		onerror: (message: string) => void;
	} = $props();

	/** A reading that takes this long has most likely been lost. */
	const STALE_MINUTES = 20;

	let busy = $state<string>();

	const minutes = (draft: PendingDraft) => Math.max(0, Math.floor((now - Date.parse(draft.job.created)) / 60_000));
	const isStale = (draft: PendingDraft) => draft.job.status === 'reading' && minutes(draft) >= STALE_MINUTES;
	const reading = $derived(drafts.some((draft) => draft.job.status === 'reading' && !isStale(draft)));
	const title = (draft: PendingDraft) =>
		recipes.find((recipe) => recipe.id === draft.job.recipe)?.name ?? draft.draft?.name ?? draft.job.source;

	async function act(id: string, action: () => Promise<unknown>) {
		busy = id;
		try {
			if ((await action()) === false) onerror('The reading could not be started, please try again.');
			await onchanged();
		} catch (error) {
			console.error(error);
			onerror('That did not work, please try again.');
		}
		busy = undefined;
	}
</script>

<section aria-label="Not published yet" class="mb-6">
	<h2 class="mb-2 text-xs font-bold tracking-wider text-stone-500 uppercase">Not published yet</h2>
	{#if reading}
		<p class="mb-3 text-sm text-stone-500">You can leave this page. Reading takes a minute or two.</p>
	{/if}
	<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#each drafts as draft (draft.id)}
			{const ready = $derived(draft.job.status === 'ready' && draft.draft)}
			{const stale = $derived(isStale(draft))}
			<li class={['flex flex-col gap-2 rounded-xl border-2 bg-white p-3', ready ? 'border-accent-600' : 'border-stone-200']}>
				<div class="flex gap-3">
					{#if draft.draft?.image}
						<img src={draftFileUrl(draft.id, draft.draft.image)} alt="" class="size-14 shrink-0 rounded-lg object-cover" />
					{/if}
					<div class="min-w-0">
						<h3 class="font-semibold break-words">{title(draft)}</h3>
						<p class="text-sm text-stone-500">
							{#if ready}
								Ready to review{draft.draft!.flags.length ? `, ${draft.draft!.flags.length} to check` : ''}
							{:else if draft.job.status === 'failed'}
								⚠️ {draft.job.error}
							{:else if stale}
								⚠️ This takes much longer than usual.
							{:else}
								⏳ Reading… started {minutes(draft) ? `${minutes(draft)} min ago` : 'just now'}
							{/if}
						</p>
					</div>
				</div>
				<div class="mt-auto flex flex-wrap gap-2">
					{#if ready}
						<a class="btn btn-primary" href="{resolve('/review')}?draft={draft.id}">Review draft</a>
					{:else if draft.job.status === 'failed' || stale}
						<button type="button" class="btn btn-secondary" disabled={busy === draft.id} onclick={() => act(draft.id, () => retryReading(token, draft))}>Try again</button>
						{#if !draft.job.recipe}
							<button type="button" class="btn btn-secondary" onclick={onassistant}>Add PDF</button>
							<button type="button" class="btn btn-secondary" onclick={onadd}>Fill in myself</button>
						{/if}
					{/if}
					<button type="button" class="ml-auto cursor-pointer text-sm text-stone-500 hover:text-red-600" disabled={busy === draft.id} onclick={() => confirm(draft.job.recipe ? 'Discard this draft? The recipe itself is kept.' : 'Discard this draft?') && act(draft.id, () => discardDraft(token, draft.id))}>Discard draft</button>
				</div>
			</li>
		{/each}
	</ul>
</section>
