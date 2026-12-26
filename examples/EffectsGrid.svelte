<script>
	let blurred = $state(false);
	let mono = $state(false);
	let elevated = $state(true);
</script>

<box class="flex flex-col flex-1 gap-3">
	<box class="flex items-center gap-2">
		<button
			class={[
				'flex items-center justify-center px-3 py-1.5 rounded-lg border transition-all duration-150 motion-safe:active:scale-[0.97]',
				elevated ? 'bg-violet-500/20 border-violet-400' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
			]}
			onclick={() => (elevated = !elevated)}
		>
			<text class={['text-xs font-medium', elevated ? 'text-violet-300' : 'text-zinc-400']}>
				{elevated ? 'shadow-lg' : 'shadow-none'}
			</text>
		</button>

		<button
			class={[
				'flex items-center justify-center px-3 py-1.5 rounded-lg border transition-all duration-150 motion-safe:active:scale-[0.97]',
				blurred ? 'bg-cyan-500/20 border-cyan-400' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
			]}
			onclick={() => (blurred = !blurred)}
		>
			<text class={['text-xs font-medium', blurred ? 'text-cyan-300' : 'text-zinc-400']}>
				{blurred ? 'blur-sm' : 'blur-none'}
			</text>
		</button>

		<button
			class={[
				'flex items-center justify-center px-3 py-1.5 rounded-lg border transition-all duration-150 motion-safe:active:scale-[0.97]',
				mono ? 'bg-amber-500/20 border-amber-400' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800'
			]}
			onclick={() => (mono = !mono)}
		>
			<text class={['text-xs font-medium', mono ? 'text-amber-300' : 'text-zinc-400']}>
				{mono ? 'saturate-0' : 'saturate-100'}
			</text>
		</button>
	</box>

	<box class="grid grid-cols-3 gap-3">
		<box
			class={[
				'relative col-span-2 aspect-video flex flex-col items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 transition-all duration-200 hover:scale-105 gap-1',
				elevated && 'shadow-lg',
				blurred && 'blur-sm',
				mono && 'saturate-0'
			]}
		>
			<box class="absolute top-2.5 right-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-950/60 border border-white/15">
				<box class="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
				<text class="text-white text-xs font-mono">LIVE</text>
			</box>
			<text class="text-white text-base font-bold">col-span-2</text>
			<text class="text-blue-100 text-xs">gradient · aspect-video · hover scale</text>
		</box>

		<box
			class={[
				'aspect-square flex flex-col items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 transition-all duration-200 hover:scale-105 gap-1',
				elevated && 'shadow-lg',
				blurred && 'blur-sm',
				mono && 'saturate-0'
			]}
		>
			<text class="text-white text-sm font-bold">1:1</text>
			<text class="text-emerald-100 text-xs">square</text>
		</box>

		<box
			class={[
				'h-16 flex items-center justify-center rounded-xl bg-violet-600 border border-violet-400/50 transition-all duration-200',
				elevated && 'shadow-md',
				mono && 'saturate-0'
			]}
		>
			<text class="text-white text-xs font-semibold">Grid A</text>
		</box>

		<box
			class={[
				'h-16 flex items-center justify-center rounded-xl bg-pink-600 border border-pink-400/50 transition-all duration-200',
				elevated && 'shadow-md',
				mono && 'saturate-0'
			]}
		>
			<text class="text-white text-xs font-semibold">Grid B</text>
		</box>

		<box
			class={[
				'h-16 flex items-center justify-center rounded-xl bg-amber-500 border border-amber-300/50 transition-all duration-200',
				elevated && 'shadow-md',
				mono && 'saturate-0'
			]}
		>
			<text class="text-zinc-950 text-xs font-semibold">Grid C</text>
		</box>
	</box>

	<box class="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-zinc-900 border-l-4 border-emerald-400">
		<box class="flex items-center gap-2.5">
			<box class="size-4 rounded-sm border-2 border-cyan-400 animate-spin" />
			<text class="text-zinc-200 text-xs font-medium">Tier 3: gradient · ring · border-l-4 · animate-spin</text>
		</box>
		<box class="px-2 py-0.5 rounded bg-zinc-800 ring-2 ring-cyan-400/70">
			<text class="text-cyan-300 text-xs font-mono">ring-2</text>
		</box>
	</box>
</box>

