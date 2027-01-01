<script lang="ts">
	import '../app.css';
	import type { ActionDef } from '$lib/actions/index.js';
	import Icon from '$lib/icons/Icon.svelte';
	import { resetSettings } from '../demoState.svelte.ts';
	import { Button } from '../ui/button/index.js';
	import * as Dialog from '../ui/dialog/index.js';
	import { panelMeta, SETTINGS_NAV_GROUPS, type SettingsPanelId } from './settingsNav.js';
	import ShortcutsPanel from './panels/ShortcutsPanel.svelte';
	import PanesPanel from './panels/PanesPanel.svelte';
	import TabsPanel from './panels/TabsPanel.svelte';
	import FocusPanel from './panels/FocusPanel.svelte';
	import ThemePanel from './panels/ThemePanel.svelte';
	import ShellPanel from './panels/ShellPanel.svelte';
	import WorkspaceDotsPanel from './panels/WorkspaceDotsPanel.svelte';

	let {
		open,
		onClose,
		actions
	}: {
		open: boolean;
		onClose: () => void;
		actions: ActionDef[];
	} = $props();

	const APP_NAME = 'TurtleOS Desktop';
	const APP_VERSION = '0.0.1';

	let activeSection = $state<SettingsPanelId>('shortcuts');

	const meta = $derived(panelMeta(activeSection));

	function selectSection(id: SettingsPanelId) {
		activeSection = id;
	}

	function handleClose() {
		activeSection = 'shortcuts';
		onClose();
	}
</script>

<Dialog.Root {open} onOpenChange={(next) => !next && handleClose()}>
	<Dialog.Content
		class="settings-modal gap-0 overflow-hidden p-0 sm:max-w-[940px]"
		showCloseButton={false}
	>
		<Dialog.Title class="sr-only">Layout settings</Dialog.Title>
		<div class="settings-modal__frame">
			<nav class="settings-nav" aria-label="Settings sections">
				<div class="settings-nav__scroll">
					{#each SETTINGS_NAV_GROUPS as group (group.id)}
						<div class="settings-nav__group">
							<div class="settings-nav__group-title">{group.label}</div>
							{#each group.items as item (item.id)}
								<Button
									variant="ghost"
									class="settings-nav__item h-auto w-full justify-start gap-2 rounded-md font-medium{activeSection ===
									item.id
										? ' settings-nav__item--active'
										: ''}"
									aria-current={activeSection === item.id ? 'page' : undefined}
									onclick={() => selectSection(item.id)}
								>
									<Icon name={item.icon} size={15} />
									<span class="settings-nav__label">{item.label}</span>
								</Button>
							{/each}
						</div>
					{/each}
				</div>

				<div class="settings-nav__footer">
					<Button
						variant="ghost"
						size="sm"
						class="settings-nav__reset h-auto justify-start px-0 text-xs"
						onclick={resetSettings}
					>
						Reset all to defaults
					</Button>
					<div class="settings-nav__brand">
						<span class="settings-nav__app">{APP_NAME}</span>
						<span class="settings-nav__version">v{APP_VERSION}</span>
					</div>
				</div>
			</nav>

			<div class="settings-modal__main">
				{#key activeSection}
					<div class="settings-modal__content" data-section={activeSection}>
						<header class="settings-content__header">
							<div class="settings-content__copy">
								<h2 class="settings-content__title">{meta.label}</h2>
								<p class="settings-content__desc">{meta.description}</p>
							</div>
							<div class="settings-content__actions">
								<Button variant="secondary" size="sm" onclick={handleClose}>Done</Button>
								<Button variant="ghost" size="icon-sm" aria-label="Close" onclick={handleClose}>
									<svg
										viewBox="0 0 24 24"
										width="16"
										height="16"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										aria-hidden="true"
									>
										<path d="M18 6 6 18M6 6l12 12" />
									</svg>
								</Button>
							</div>
						</header>

						<div class="settings-modal__body">
							{#if activeSection === 'shortcuts'}
								<ShortcutsPanel {actions} />
							{:else if activeSection === 'panes'}
								<PanesPanel />
							{:else if activeSection === 'tabs'}
								<TabsPanel />
							{:else if activeSection === 'focus'}
								<FocusPanel />
							{:else if activeSection === 'theme'}
								<ThemePanel />
							{:else if activeSection === 'shell'}
								<ShellPanel />
							{:else}
								<WorkspaceDotsPanel />
							{/if}
						</div>
					</div>
				{/key}
			</div>
		</div>
	</Dialog.Content>
</Dialog.Root>

<style>
	/* Controls sit on near-panel surfaces, so derive their fills and edges from the
	   text color: edges and switch tracks need 3:1 against the section card. */
	:global(.settings-modal) {
		--settings-edge: color-mix(in srgb, var(--hl-fg, #e6e9ec) 50%, var(--hl-panel, #2f353b));
		--settings-fill: color-mix(in srgb, var(--hl-fg, #e6e9ec) 14%, var(--hl-panel, #2f353b));
		--color-input: var(--settings-edge);
		--color-border: var(--settings-edge);
		--color-background: var(--settings-fill);
		--color-secondary: var(--settings-fill);
		--color-muted: color-mix(in srgb, var(--hl-fg, #e6e9ec) 20%, var(--hl-panel, #2f353b));
	}

	/* Light accents are too pale for fills on white; deepen them with the text color. */
	:global(:root.light .settings-modal) {
		--color-primary: color-mix(in srgb, var(--hl-local-accent) 60%, var(--hl-fg));
	}

	:global(.settings-modal [data-slot='switch'][data-state='unchecked']) {
		background: var(--settings-edge);
	}

	:global(.settings-modal [data-slot='switch-thumb']) {
		background: #fff;
	}

	:global(.settings-modal) {
		width: min(940px, 100%);
		height: min(720px, calc(100vh - 2.5rem));
		display: flex;
		flex-direction: column;
		background: var(--hl-panel, #2f353b);
		color: var(--hl-fg, #e6e9ec);
		border: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 70%, transparent);
		border-radius: 12px;
		box-shadow: 0 24px 70px rgb(0 0 0 / 0.5);
		overflow: hidden;
	}

	.settings-modal__frame {
		display: flex;
		min-height: 0;
		flex: 1;
	}

	/* ── Nav ── */
	.settings-nav {
		width: 13rem;
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		border-right: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 45%, transparent);
	}

	.settings-nav__scroll {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 0.85rem 0.6rem;
		overflow-y: auto;
		flex: 1;
		min-height: 0;
	}

	.settings-nav__group {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.settings-nav__group-title {
		padding: 0 0.5rem 0.35rem;
		font-size: 0.68rem;
		font-weight: 500;
		color: var(--hl-muted, #8b949e);
	}

	:global(.settings-nav__item) {
		appearance: none;
		border: none;
		border-radius: 6px;
		background: transparent;
		color: var(--hl-muted, #8b949e);
		text-align: left;
		padding: 0.42rem 0.5rem;
		cursor: pointer;
		display: flex;
		align-items: center;
		gap: 0.55rem;
		font-size: 0.78rem;
		font-weight: 500;
		line-height: 1;
	}

	:global(.settings-nav__item svg) {
		flex-shrink: 0;
		opacity: 0.85;
	}

	:global(.settings-nav__item):hover {
		background: color-mix(in srgb, var(--hl-fg, #e6e9ec) 7%, transparent);
		color: var(--hl-fg, #e6e9ec);
	}

	:global(.settings-nav__item--active) {
		background: color-mix(in srgb, var(--hl-fg, #e6e9ec) 10%, transparent);
		color: var(--hl-fg, #e6e9ec);
	}

	:global(.settings-nav__item--active svg) {
		opacity: 1;
	}

	.settings-nav__label {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.settings-nav__footer {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		padding: 0.7rem 0.85rem 0.9rem;
		border-top: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 40%, transparent);
	}

	:global(.settings-nav__reset) {
		appearance: none;
		border: none;
		background: transparent;
		color: var(--hl-muted, #8b949e);
		text-align: left;
		padding: 0;
		font-size: 0.7rem;
		cursor: pointer;
	}

	:global(.settings-nav__reset):hover {
		color: var(--hl-fg, #e6e9ec);
	}

	.settings-nav__brand {
		display: flex;
		flex-direction: column;
		gap: 0.05rem;
	}

	.settings-nav__app {
		font-size: 0.72rem;
		font-weight: 600;
		color: var(--hl-fg, #e6e9ec);
	}

	.settings-nav__version {
		font-size: 0.64rem;
		color: var(--hl-muted, #8b949e);
	}

	/* ── Main ── */
	.settings-modal__main {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}

	.settings-modal__content {
		display: flex;
		flex-direction: column;
		min-height: 0;
		flex: 1;
	}

	.settings-content__header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.1rem 1.35rem 0.7rem;
		flex-shrink: 0;
	}

	.settings-content__copy {
		min-width: 0;
	}

	.settings-content__title {
		margin: 0;
		font-size: 0.98rem;
		font-weight: 600;
	}

	.settings-content__desc {
		margin: 0.25rem 0 0;
		font-size: 0.72rem;
		color: var(--hl-muted, #8b949e);
		line-height: 1.4;
		max-width: 46ch;
	}

	.settings-content__actions {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		flex-shrink: 0;
	}

	.settings-modal__body {
		padding: 0.35rem 1.35rem 1.35rem;
		overflow-y: auto;
		flex: 1;
	}

	@media (max-width: 720px) {
		:global(.settings-modal) {
			height: min(760px, calc(100vh - 2.5rem));
		}

		.settings-modal__frame {
			flex-direction: column;
		}

		.settings-nav {
			width: 100%;
			border-right: none;
			border-bottom: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 45%, transparent);
		}

		.settings-nav__scroll {
			flex-direction: row;
			gap: 0.5rem;
			padding: 0.5rem 0.6rem;
			overflow-x: auto;
		}

		.settings-nav__group {
			flex-direction: row;
			gap: 0.3rem;
		}

		.settings-nav__group-title,
		.settings-nav__footer {
			display: none;
		}
	}
</style>
