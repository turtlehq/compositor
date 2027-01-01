<script lang="ts">
	import type { Workspace } from './demoState.svelte.ts';
	import { isWorkspaceProjectionPending } from './demoState.svelte.ts';
	import WorkspaceIcon from './WorkspaceIcon.svelte';
	import {
		WORKSPACE_ICON_IDS,
		resolveWorkspaceIconId,
		type WorkspaceIconId
	} from './workspaceIcons.js';
	import { COMPOSITOR_MODE_CATALOG, type CompositorMode } from './compositorModes.js';
	import {
		defaultLayoutPresetForMode,
		LAYOUT_PRESET_CATALOG,
		type LayoutPresetId
	} from './compositor/layoutPresets.js';
	import {
		defaultFloatingPreset,
		FLOATING_PRESET_CATALOG,
		type FloatingPresetId
	} from './compositor/floatingPresets.js';
	import * as Dialog from './ui/dialog/index.js';
	import { Button } from './ui/button/index.js';
	import { Input } from './ui/input/index.js';
	import { Label } from './ui/label/index.js';
	import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group/index.js';

	let {
		open,
		workspace,
		canCloseDesktop,
		onClose,
		onRename,
		onSetIcon,
		onApplyProjection,
		onResetLayout,
		onDuplicate,
		onCloseDesktop
	}: {
		open: boolean;
		workspace: Workspace;
		canCloseDesktop: boolean;
		onClose: () => void;
		onRename: (name: string) => void;
		onSetIcon: (icon: WorkspaceIconId) => void;
		onApplyProjection: (mode: CompositorMode, preset?: LayoutPresetId | FloatingPresetId) => void;
		onResetLayout: () => void;
		onDuplicate: () => void;
		onCloseDesktop: () => void;
	} = $props();

	let draftName = $state('');
	let projectionMode = $state<CompositorMode>('tiling');
	let tilingPreset = $state<LayoutPresetId>(defaultLayoutPresetForMode('tiling'));
	let floatingPreset = $state<FloatingPresetId>(defaultFloatingPreset());

	const enabledModes = $derived(COMPOSITOR_MODE_CATALOG.filter((e) => e.enabled));
	const currentModeLabel = $derived(
		COMPOSITOR_MODE_CATALOG.find((e) => e.id === workspace.compositorMode)?.label ?? 'Unknown'
	);
	const projectionDirty = $derived(
		projectionMode !== (workspace.compositorMode ?? 'tiling') ||
			(projectionMode === 'tiling' &&
				tilingPreset !== (workspace.layoutPreset ?? defaultLayoutPresetForMode('tiling'))) ||
			(projectionMode === 'floating' &&
				floatingPreset !== (workspace.floatingPreset ?? defaultFloatingPreset()))
	);

	$effect(() => {
		if (!open) return;
		draftName = workspace.name;
		const mode = workspace.compositorMode ?? 'tiling';
		projectionMode = COMPOSITOR_MODE_CATALOG.find((e) => e.id === mode && e.enabled)
			? mode
			: 'tiling';
		tilingPreset =
			workspace.layoutPreset === 'empty' || workspace.layoutPreset === 'zed-like'
				? workspace.layoutPreset
				: defaultLayoutPresetForMode('tiling');
		floatingPreset =
			workspace.floatingPreset === 'empty' || workspace.floatingPreset === 'editor'
				? workspace.floatingPreset
				: defaultFloatingPreset();
	});

	function commitName() {
		const name = draftName.trim();
		if (name && name !== workspace.name) onRename(name);
		else draftName = workspace.name;
	}

	function applyProjection() {
		if (projectionMode === 'tiling') {
			onApplyProjection(projectionMode, tilingPreset);
			return;
		}
		if (projectionMode === 'floating') {
			onApplyProjection(projectionMode, floatingPreset);
			return;
		}
		onApplyProjection(projectionMode);
	}
</script>

<Dialog.Root
	open={open && !isWorkspaceProjectionPending(workspace)}
	onOpenChange={(next) => {
		if (!next) onClose();
	}}
>
	<Dialog.Content class="gap-0 p-0 sm:max-w-md">
		<Dialog.Header class="border-b px-4 py-3">
			<Dialog.Title class="text-sm font-semibold">Desktop</Dialog.Title>
		</Dialog.Header>

		<div class="flex max-h-[70vh] flex-col gap-4 overflow-auto p-4">
			<section class="flex flex-col gap-2">
				<h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
					Identity
				</h3>
				<div class="flex flex-col gap-1.5">
					<Label for="ws-desktop-name" class="text-xs">Name</Label>
					<Input
						id="ws-desktop-name"
						bind:value={draftName}
						onblur={commitName}
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								commitName();
							}
						}}
					/>
				</div>
				<div class="flex flex-col gap-1.5">
					<span class="text-xs">Icon</span>
					<ToggleGroup
						type="single"
						variant="outline"
						value={resolveWorkspaceIconId(workspace)}
						onValueChange={(value) => value && onSetIcon(value as WorkspaceIconId)}
						class="flex-wrap"
						aria-label="Desktop icon"
					>
						{#each WORKSPACE_ICON_IDS as iconId (iconId)}
							<ToggleGroupItem
								value={iconId}
								aria-label={iconId}
								title={iconId}
								size="sm"
								class="size-7 min-w-7 p-0"
							>
								<WorkspaceIcon icon={iconId} />
							</ToggleGroupItem>
						{/each}
					</ToggleGroup>
				</div>
			</section>

			<section class="flex flex-col gap-2">
				<h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
					Compositor
				</h3>
				<p class="text-xs leading-snug text-muted-foreground">
					Current: <strong class="text-foreground">{currentModeLabel}</strong>. Applying a
					projection replaces this desktop&apos;s layout.
				</p>
				<ToggleGroup
					type="single"
					variant="outline"
					size="sm"
					value={projectionMode}
					onValueChange={(value) => value && (projectionMode = value as CompositorMode)}
					class="flex-wrap"
					aria-label="Compositor mode"
				>
					{#each enabledModes as entry (entry.id)}
						<ToggleGroupItem value={entry.id}>{entry.label}</ToggleGroupItem>
					{/each}
				</ToggleGroup>
				{#if projectionMode === 'tiling'}
					<ToggleGroup
						type="single"
						variant="outline"
						size="sm"
						value={tilingPreset}
						onValueChange={(value) => value && (tilingPreset = value as LayoutPresetId)}
						class="flex-wrap"
						aria-label="Layout presets"
					>
						{#each LAYOUT_PRESET_CATALOG as preset (preset.id)}
							<ToggleGroupItem value={preset.id}>{preset.label}</ToggleGroupItem>
						{/each}
					</ToggleGroup>
				{:else if projectionMode === 'floating'}
					<ToggleGroup
						type="single"
						variant="outline"
						size="sm"
						value={floatingPreset}
						onValueChange={(value) => value && (floatingPreset = value as FloatingPresetId)}
						class="flex-wrap"
						aria-label="Floating presets"
					>
						{#each FLOATING_PRESET_CATALOG as preset (preset.id)}
							<ToggleGroupItem value={preset.id}>{preset.label}</ToggleGroupItem>
						{/each}
					</ToggleGroup>
				{/if}
				<Button
					variant="secondary"
					disabled={!projectionDirty}
					onclick={applyProjection}
					class="w-fit"
				>
					Apply projection
				</Button>
			</section>

			<section class="flex flex-col gap-2">
				<h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Actions</h3>
				<div class="flex flex-col gap-2">
					<Button variant="secondary" onclick={onDuplicate}>Duplicate desktop</Button>
					<Button variant="secondary" onclick={onResetLayout}>Reset layout</Button>
					<Button variant="destructive" disabled={!canCloseDesktop} onclick={onCloseDesktop}>
						Close desktop
					</Button>
				</div>
			</section>
		</div>
	</Dialog.Content>
</Dialog.Root>
