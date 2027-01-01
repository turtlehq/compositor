<script lang="ts">
	import type { ActionDef } from '$lib/actions/index.js';
	import {
		chordId,
		chordKeyFromEvent,
		formatChord,
		getNormalizedModifier
	} from '$lib/shortcuts/index.js';
	import type { ShortcutChord } from '$lib/shortcuts/types.js';
	import { chordOverrides, persistChords, settingsModalUi } from '../../demoState.svelte.ts';
	import { ACTION_CATEGORY_LABELS } from '../labels.js';
	import SettingsSection from '../components/SettingsSection.svelte';
	import { Button } from '../../ui/button/index.js';
	import { Input } from '../../ui/input/index.js';

	let { actions }: { actions: ActionDef[] } = $props();

	let recordingId = $state<string | null>(null);
	let needsModifier = $state(false);
	let search = $state('');

	const visible = $derived.by(() => {
		const words = search.toLowerCase().split(/\s+/).filter(Boolean);
		return actions.filter((action) => {
			const text = [
				action.label,
				ACTION_CATEGORY_LABELS[action.category] ?? action.category,
				...(action.keywords ?? []),
				...chordsOf(action).map((chord) => formatChord(chord))
			]
				.join(' ')
				.toLowerCase();
			return words.every((word) => text.includes(word));
		});
	});

	const categories = $derived(Array.from(new Set(visible.map((action) => action.category))));

	/** Actions per chord, over the whole catalog so search never hides a conflict. */
	const actionsByChord = $derived.by(() => {
		const map: Record<string, ActionDef[]> = {};
		for (const action of actions) {
			for (const id of new Set(chordsOf(action).map(chordId))) (map[id] ??= []).push(action);
		}
		return map;
	});

	/** Every active chord; the catalog already has overrides applied. */
	function chordsOf(action: ActionDef): ShortcutChord[] {
		return [...(action.chord ? [action.chord] : []), ...(action.altChords ?? [])];
	}

	function conflictsFor(action: ActionDef): string[] {
		return chordsOf(action).flatMap((chord) => {
			const others = (actionsByChord[chordId(chord)] ?? []).filter((a) => a.id !== action.id);
			return others.length
				? [`${formatChord(chord)} is also used by ${others.map((a) => a.label).join(', ')}`]
				: [];
		});
	}

	function isOverridden(id: string): boolean {
		return Object.prototype.hasOwnProperty.call(chordOverrides, id);
	}

	function toggleRecording(id: string) {
		recordingId = recordingId === id ? null : id;
		needsModifier = false;
	}

	function resetChord(id: string) {
		delete chordOverrides[id];
		persistChords();
	}

	function unbindChord(id: string) {
		chordOverrides[id] = null;
		persistChords();
	}

	function handleRecordKey(event: KeyboardEvent) {
		if (!recordingId) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		if (event.key === 'Escape') {
			recordingId = null;
			return;
		}
		const key = chordKeyFromEvent(event);
		if (!key) return;
		const modifier = getNormalizedModifier(event);
		// The dispatcher ignores bare keys, and Shift + a character is just typing.
		if (!modifier || (modifier === 'shift' && key.length === 1)) {
			needsModifier = true;
			return;
		}
		chordOverrides[recordingId] = { modifier, key };
		persistChords();
		recordingId = null;
	}

	$effect(() => {
		if (!recordingId) return;
		settingsModalUi.recordingChord = true;
		window.addEventListener('keydown', handleRecordKey, { capture: true });
		return () => {
			settingsModalUi.recordingChord = false;
			window.removeEventListener('keydown', handleRecordKey, { capture: true });
		};
	});
</script>

<p class="settings-panel-hint">
	Click a shortcut, then press the new combination. <kbd>Esc</kbd> cancels; use <em>Unbind</em> to disable.
</p>

<Input
	type="search"
	class="mb-4"
	placeholder="Search shortcuts"
	aria-label="Search shortcuts"
	bind:value={search}
/>

{#if !visible.length}
	<p class="settings-panel-hint">No shortcuts match “{search}”.</p>
{/if}

{#each categories as category (category)}
	{@const list = visible.filter((action) => action.category === category)}
	{#if list.length}
		<SettingsSection title={ACTION_CATEGORY_LABELS[category] ?? category}>
			<ul class="settings-keys">
				{#each list as action (action.id)}
					<li class="settings-key">
						<span class="settings-key__label">
							{action.label}
							{#if recordingId === action.id && needsModifier}
								<span class="settings-key__note" role="status">
									Include a modifier such as {formatChord({ modifier: 'mod', key: 'j' })}
								</span>
							{:else}
								{#each conflictsFor(action) as conflict (conflict)}
									<span class="settings-key__note">{conflict}</span>
								{/each}
							{/if}
						</span>
						<span class="settings-key__controls">
							{#if action.altChords?.length && recordingId !== action.id}
								<span class="settings-key__alts">
									or {action.altChords.map((chord) => formatChord(chord)).join(', ')}
								</span>
							{/if}
							<Button
								variant="outline"
								size="sm"
								class="settings-key__chord min-w-24 font-mono text-xs {recordingId === action.id
									? 'settings-key__chord--recording'
									: ''} {isOverridden(action.id) ? 'settings-key__chord--custom' : ''}"
								aria-label={`Change shortcut for ${action.label}`}
								onclick={() => toggleRecording(action.id)}
							>
								{#if recordingId === action.id}
									Press keys…
								{:else if action.chord}
									{formatChord(action.chord)}
								{:else}
									Unbound
								{/if}
							</Button>
							{#if isOverridden(action.id)}
								<Button
									variant="ghost"
									size="icon-sm"
									title="Reset to default"
									aria-label={`Reset ${action.label}`}
									onclick={() => resetChord(action.id)}
								>
									<svg
										viewBox="0 0 24 24"
										width="13"
										height="13"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
									>
										<path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
										<path d="M3 3v5h5" />
									</svg>
								</Button>
							{/if}
							{#if chordsOf(action).length}
								<Button
									variant="ghost"
									size="icon-sm"
									title="Unbind"
									aria-label={`Unbind ${action.label}`}
									onclick={() => unbindChord(action.id)}
								>
									<svg
										viewBox="0 0 24 24"
										width="13"
										height="13"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										aria-hidden="true"
									>
										<path d="M18 6 6 18M6 6l12 12" />
									</svg>
								</Button>
							{/if}
						</span>
					</li>
				{/each}
			</ul>
		</SettingsSection>
	{/if}
{/each}

<style>
	.settings-panel-hint {
		margin: 0 0 0.85rem;
		font-size: 0.74rem;
		color: var(--hl-muted, #8b949e);
		line-height: 1.45;
	}

	.settings-keys {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.settings-key {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.45rem 0.75rem;
		border-bottom: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 30%, transparent);
	}

	.settings-key:last-child {
		border-bottom: none;
	}

	.settings-key__label {
		font-size: 0.76rem;
	}

	.settings-key__note {
		display: block;
		margin-top: 0.15rem;
		font-size: 0.68rem;
		color: color-mix(in srgb, #d9a13b 50%, var(--hl-fg, #e6e9ec));
	}

	.settings-key__alts {
		font-size: 0.68rem;
		color: var(--hl-muted, #8b949e);
		white-space: nowrap;
	}

	.settings-key__controls {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}

	:global(.settings-key__chord--custom) {
		border-color: var(--hl-local-accent, #3db8ff);
	}

	:global(.settings-key__chord--recording) {
		border-color: var(--hl-local-accent, #3db8ff);
		color: var(--hl-local-accent, #3db8ff);
	}

	kbd {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.85em;
		padding: 1px 4px;
		border: 1px solid var(--hl-frame, #5a6570);
		border-radius: 4px;
	}
</style>
