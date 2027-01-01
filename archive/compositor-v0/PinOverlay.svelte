<script>
	import { pointOf, releasePointerCapture, setPointerCapture } from '#platform';
	import { getSurfaceAttachment } from './surface.js';

	let {
		open = false,
		chassis = 'modal',
		dockWidth = 380,
		tabs = [],
		activeTab = null,
		views = {},
		mountCounts = {},
		isWaylandHost = false,
		palette,
		stageViewport = { width: 1280, height: 760 },
		onClose,
		onToggleChassis,
		onSelectTab,
		onUnpin,
		onCloseTab,
		onDockWidthChange
	} = $props();

	let resizingDock = $state(false);
	let dockResizeTarget = null;

	const tabItems = $derived.by(() => {
		const out = [];
		for (let i = 0; i < tabs.length; i++) {
			const tabId = tabs[i];
			const v = views[tabId];
			out.push({
				tabId,
				title: v ? v.title : tabId,
				isActive: tabId === activeTab
			});
		}
		return out;
	});

	const cardRect = $derived.by(() => {
		const sw = Math.max(360, stageViewport.width);
		const sh = Math.max(240, stageViewport.height);
		if (chassis === 'dock') {
			const w = Math.max(260, Math.min(Math.min(720, sw - 120), Math.round(dockWidth)));
			return { x: sw - w - 6, y: 6, w, h: sh - 12 };
		}
		const w = Math.max(420, Math.min(820, Math.round(sw * 0.66)));
		const h = Math.max(300, Math.min(580, Math.round(sh * 0.72)));
		return {
			x: Math.round((sw - w) / 2),
			y: Math.round((sh - h) / 2),
			w,
			h
		};
	});

	function rectClass(r) {
		return (
			'absolute left-[' +
			Math.round(r.x) +
			'px] top-[' +
			Math.round(r.y) +
			'px] w-[' +
			Math.max(1, Math.round(r.w)) +
			'px] h-[' +
			Math.max(1, Math.round(r.h)) +
			'px]'
		);
	}

	function onDockHandleDown(ev) {
		const target = ev.currentTarget || ev.target;
		if (target) setPointerCapture(target, ev.pointerId || 1);
		dockResizeTarget = target;
		resizingDock = true;
	}

	function onDockHandleMove(ev) {
		if (!resizingDock) return;
		const pt = pointOf(ev);
		const nextW = Math.max(260, Math.min(720, Math.round(stageViewport.width - pt.x - 6)));
		if (onDockWidthChange) onDockWidthChange(nextW);
	}

	function onDockHandleUp(ev) {
		if (!resizingDock) return;
		if (dockResizeTarget) releasePointerCapture(dockResizeTarget, ev.pointerId || 1);
		dockResizeTarget = null;
		resizingDock = false;
	}
</script>

<!-- Keep mounted whenever tabs exist so live surfaces NEVER unmount across hide/show or modal<->dock swaps! -->
{#if tabs.length > 0 || open}
	<!-- Modal backdrop scrim (only visible when open + modal) -->
	{#if open && chassis === 'modal'}
		<box
			class="absolute inset-0 bg-[#000000]/45 z-30"
			onpointerdown={() => onClose && onClose()}
		/>
	{/if}

	<!-- Single keyed chassis card -->
	<box
		class="{rectClass(cardRect)} z-40 rounded-lg {palette.overlayCardBg} border {palette.borderFocus} overflow-hidden flex flex-col {open ? '' : 'hidden'}"
	>
		<!-- Dock left-edge resize handle -->
		{#if chassis === 'dock'}
			<box
				class="absolute left-0 top-0 bottom-0 w-[6px] z-50 {resizingDock ? 'bg-[#5ab6f8]/60' : 'bg-transparent hover:bg-[#5ab6f8]/35'}"
				onpointerdown={onDockHandleDown}
				onpointermove={onDockHandleMove}
				onpointerup={onDockHandleUp}
			/>
		{/if}

		<!-- Pin Overlay header + tab strip -->
		<box class="w-full h-[32px] {palette.paneHeaderBg} border-b {palette.borderSubtle} px-2 flex flex-row items-center justify-between gap-2">
			<box class="flex flex-row items-center gap-1 overflow-hidden">
				<box class="px-1.5 py-0.5 rounded {palette.accentBg} border {palette.accentBorder}">
					<text class="text-[10px] font-semibold {palette.accentText}">PIN</text>
				</box>
				{#each tabItems as tab (tab.tabId)}
					<box
						class="px-2 py-0.5 rounded flex flex-row items-center gap-1.5 {tab.isActive ? palette.activePillBg : 'bg-transparent'}"
					>
						<button onclick={() => onSelectTab && onSelectTab(tab.tabId)}>
							<text class="text-[11px] {tab.isActive ? palette.fg : palette.muted}">
								{tab.title}
							</text>
						</button>
						<button class="w-[14px] flex items-center justify-center" onclick={() => onCloseTab && onCloseTab(tab.tabId)}>
							<text class="text-[10px] {palette.dim}">×</text>
						</button>
					</box>
				{/each}
			</box>

			<box class="flex flex-row items-center gap-1">
				{#if activeTab}
					<button
						class="px-2 py-0.5 rounded {palette.controlBg} {palette.controlHoverBg} border {palette.borderSubtle}"
						onclick={() => onUnpin && onUnpin(activeTab)}
					>
						<text class="text-[10px] {palette.fg}">Unpin</text>
					</button>
				{/if}
				<button
					class="px-2 py-0.5 rounded {palette.controlBg} {palette.controlHoverBg} border {palette.borderSubtle}"
					onclick={() => onToggleChassis && onToggleChassis()}
				>
					<text class="text-[10px] {palette.muted}">{chassis === 'modal' ? 'Dock' : 'Modal'}</text>
				</button>
				<button
					class="px-1.5 py-0.5 rounded {palette.controlHoverBg}"
					onclick={() => onClose && onClose()}
				>
					<text class="text-[11px] {palette.muted}">×</text>
				</button>
			</box>
		</box>

		<!-- Single keyed view stack: never unmounts when toggling modal<->dock or switching desks -->
		<box class="relative w-full flex-1 {palette.contentBg} overflow-hidden">
			{#if tabs.length === 0}
				<box class="w-full h-full flex flex-col items-center justify-center gap-1.5">
					<text class="text-[12px] {palette.muted}">No pinned views yet</text>
					<text class="text-[10px] {palette.dim}">Press Alt+P or click Pin on any pane to carry it across workspaces.</text>
				</box>
			{/if}
			{#each tabs as tabId (tabId)}
				<box class="absolute inset-0 overflow-hidden {tabId === activeTab ? '' : 'hidden'}">
					{#if isWaylandHost}
						<surface {@attach getSurfaceAttachment(tabId)} class="w-full h-full overflow-hidden" />
					{:else}
						<box {@attach getSurfaceAttachment(tabId)} class="w-full h-full p-4 flex flex-col justify-between">
							<box class="flex flex-col gap-2">
								<box class="flex flex-row items-center justify-between">
									<text class="text-[12px] font-semibold {palette.fg}">
										{views[tabId] ? views[tabId].title : tabId}
									</text>
									<box class="px-1.5 py-0.5 rounded bg-[#56c271]/15 border border-[#56c271]/40">
										<text class="text-[10px] text-[#56c271]">Mount: {mountCounts[tabId] || 1}</text>
									</box>
								</box>
								<text class="text-[11px] {palette.muted}">
									Pinned in {chassis} chassis — survives workspace switches &amp; modal ↔ dock flips without remounting.
								</text>
							</box>
							<text class="text-[10px] {palette.dim}">
								id={tabId} · {Math.round(cardRect.w)}×{Math.round(cardRect.h - 32)}
							</text>
						</box>
					{/if}
				</box>
			{/each}
		</box>
	</box>
{/if}
