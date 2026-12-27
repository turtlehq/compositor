<script lang="ts">
	import type { ActionDef } from '$lib/actions/index.js';
	import { formatChord } from '$lib/shortcuts/index.js';
	import { chordOverrides } from './demoState.svelte.ts';
	import { demoChrome } from './demoChrome.svelte.ts';
	import { THEME_PRESETS } from '$lib/theme/index.js';
	import type { ThemePresetMeta } from '$lib/theme/types.js';
	import type { ShortcutChord } from '$lib/shortcuts/types.js';
	import * as Command from './ui/command/index.js';
	import { SvelteMap } from 'svelte/reactivity';

	const CATEGORY_ORDER = [
		'navigation',
		'workspace',
		'tab',
		'layout',
		'editor',
		'system',
		'browser'
	] as const;

	const CATEGORY_LABELS: Record<string, string> = {
		navigation: 'Navigation',
		workspace: 'Workspaces',
		tab: 'Tabs',
		layout: 'Panes & split',
		editor: 'Editor',
		system: 'System',
		browser: 'Browser'
	};

	let {
		actions,
		activeThemePresetId,
		onRunAction,
		onApplyTheme
	}: {
		actions: ActionDef[];
		activeThemePresetId: string;
		onRunAction: (action: ActionDef) => void;
		onApplyTheme: (presetId: string) => void;
	} = $props();

	const themesMode = $derived(demoChrome.commandPaletteMode === 'themes');

	const filteredActions = $derived.by(() => {
		const query = demoChrome.paletteQuery.trim().toLowerCase();
		return actions.filter((action) => {
			if (action.hidden) return false;
			if (!query) return true;
			const chordLabel = chordLabelFor(action);
			return (
				action.label.toLowerCase().includes(query) ||
				(action.keywords ?? []).some((keyword) => keyword.includes(query)) ||
				(chordLabel?.toLowerCase().includes(query) ?? false)
			);
		});
	});

	const groupedActions = $derived.by(() => {
		const map = new SvelteMap<string, ActionDef[]>();
		for (const action of filteredActions) {
			const list = map.get(action.category) ?? [];
			list.push(action);
			map.set(action.category, list);
		}
		return CATEGORY_ORDER.filter((category) => map.has(category)).map((category) => ({
			category,
			label: CATEGORY_LABELS[category] ?? category,
			actions: map.get(category)!
		}));
	});

	const filteredThemePresets = $derived.by(() => {
		const query = demoChrome.paletteQuery.trim().toLowerCase();
		return THEME_PRESETS.filter((preset: ThemePresetMeta) => {
			if (!query) return true;
			const haystack = `${preset.name} ${preset.description ?? ''} ${preset.id}`.toLowerCase();
			return haystack.includes(query);
		});
	});

	function chordFor(action: ActionDef): ShortcutChord | undefined {
		if (Object.prototype.hasOwnProperty.call(chordOverrides, action.id)) {
			return chordOverrides[action.id] ?? undefined;
		}
		return action.chord;
	}

	function chordLabelFor(action: ActionDef): string | null {
		const primary = chordFor(action);
		if (!primary) return null;
		const alts = action.altChords?.map((c) => formatChord(c)).join(' · ');
		const main = formatChord(primary);
		return alts ? `${main} · ${alts}` : main;
	}

	function handleRun(action: ActionDef) {
		onRunAction(action);
	}

	function handleTheme(presetId: string) {
		onApplyTheme(presetId);
	}
</script>

<Command.Dialog
	bind:open={demoChrome.commandPaletteOpen}
	shouldFilter={false}
	title={themesMode ? 'Switch theme' : 'Command palette'}
	description={themesMode ? 'Search for a theme to apply.' : 'Search for a command to run.'}
	class="sm:max-w-lg"
>
	<Command.Input
		bind:value={demoChrome.paletteQuery}
		placeholder={themesMode ? 'Search themes…' : 'Type a command or search…'}
	/>
	<Command.List>
		<Command.Empty>No results found.</Command.Empty>
		{#if themesMode}
			<Command.Group heading="Themes">
				{#each filteredThemePresets as preset (preset.id)}
					<Command.Item value={preset.id} onSelect={() => handleTheme(preset.id)}>
						<span class="flex flex-col gap-0.5">
							<span>{preset.name}</span>
							{#if preset.description}
								<span class="text-muted-foreground text-xs">{preset.description}</span>
							{/if}
						</span>
						{#if preset.id === activeThemePresetId}
							<Command.Shortcut>Active</Command.Shortcut>
						{/if}
					</Command.Item>
				{/each}
			</Command.Group>
		{:else}
			{#each groupedActions as group, index (group.category)}
				{#if index > 0}
					<Command.Separator />
				{/if}
				<Command.Group heading={group.label}>
					{#each group.actions as action (action.id)}
						<Command.Item value={action.id} onSelect={() => handleRun(action)}>
							<span>{action.label}</span>
							{#if chordLabelFor(action)}
								<Command.Shortcut>{chordLabelFor(action)}</Command.Shortcut>
							{/if}
						</Command.Item>
					{/each}
				</Command.Group>
			{/each}
		{/if}
	</Command.List>
</Command.Dialog>
