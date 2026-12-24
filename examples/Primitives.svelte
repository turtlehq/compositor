<script>
	const icons = [
		{ name: 'search', label: 'search' },
		{ name: 'home', label: 'home' },
		{ name: 'settings', label: 'settings' },
		{ name: 'user', label: 'user' },
		{ name: 'bell', label: 'bell' },
		{ name: 'mail', label: 'mail' },
		{ name: 'heart', label: 'heart' },
		{ name: 'star', label: 'star' },
		{ name: 'edit', label: 'edit' },
		{ name: 'trash', label: 'trash' },
		{ name: 'copy', label: 'copy' },
		{ name: 'folder', label: 'folder' },
		{ name: 'file', label: 'file' },
		{ name: 'terminal', label: 'terminal' },
		{ name: 'code', label: 'code' },
		{ name: 'globe', label: 'globe' },
		{ name: 'eye', label: 'eye' },
		{ name: 'check', label: 'check' },
		{ name: 'x', label: 'x' },
		{ name: 'plus', label: 'plus' },
		{ name: 'menu', label: 'menu' },
		{ name: 'arrow-left', label: 'arrow-left' },
		{ name: 'arrow-right', label: 'arrow-right' },
		{ name: 'chevron-down', label: 'chevron-down' },
		{ name: 'external-link', label: 'external-link' },
		{ name: 'download', label: 'download' },
		{ name: 'loader', label: 'loader' },
		{ name: 'info', label: 'info' },
		{ name: 'alert-circle', label: 'alert-circle' },
		{ name: 'panel-left', label: 'panel-left' },
		{ name: 'maximize', label: 'maximize' },
		{ name: 'grip-vertical', label: 'grip-vertical' },
	];

	let showPortal = $state(false);

	const scrollItems = Array.from({ length: 20 }, (_, i) => ({
		id: i,
		label: `Scroll item ${i + 1}`
	}));
</script>

<box class="flex flex-col flex-1 gap-4">
	<!-- Section: Icons -->
	<box class="flex flex-col gap-2">
		<text class="text-zinc-300 text-sm font-semibold">{'<icon>'} — Lucide icons</text>
		<box class="flex flex-wrap gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
			{#each icons as ic (ic.name)}
				<box class="flex flex-col items-center gap-1.5 w-14">
					<icon name={ic.name} class="size-5 text-zinc-400" />
					<text class="text-zinc-500 text-[9px]">{ic.label}</text>
				</box>
			{/each}
		</box>
	</box>

	<!-- Section: Scroll -->
	<box class="flex flex-col gap-2">
		<text class="text-zinc-300 text-sm font-semibold">{'<scroll>'} — native scrolling</text>
		<scroll class="flex flex-col gap-1 h-32 p-2 rounded-lg bg-zinc-900 border border-zinc-800">
			{#each scrollItems as item (item.id)}
				<box class="flex items-center px-3 py-1.5 rounded bg-zinc-800">
					<text class="text-zinc-300 text-xs">{item.label}</text>
				</box>
			{/each}
		</scroll>
	</box>

	<!-- Section: Portal -->
	<box class="flex flex-col gap-2">
		<text class="text-zinc-300 text-sm font-semibold">{'<portal>'} — overlay layer</text>
		<button
			class="flex items-center justify-center h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 transition-colors duration-150"
			onclick={() => (showPortal = !showPortal)}
		>
			<text class="text-white text-sm font-medium">
				{showPortal ? 'Close portal' : 'Open portal'}
			</text>
		</button>

		{#if showPortal}
			<portal>
				<box class="absolute flex items-center justify-center inset-0 bg-black/60">
					<box class="flex flex-col gap-3 p-5 w-72 rounded-xl bg-zinc-900 border border-zinc-700">
						<text class="text-white text-base font-semibold">Portal overlay</text>
						<text class="text-zinc-400 text-sm">
							This box is rendered in a root overlay layer via {'<portal>'}, above all other content.
						</text>
						<button
							class="flex items-center justify-center h-9 rounded-lg bg-zinc-700 hover:bg-zinc-600 transition-colors duration-150"
							onclick={() => (showPortal = false)}
						>
							<text class="text-zinc-200 text-sm font-medium">Dismiss</text>
						</button>
					</box>
				</box>
			</portal>
		{/if}
	</box>
</box>
