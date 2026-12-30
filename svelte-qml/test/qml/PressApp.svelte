<script>
	let log = $state('');
	const say = (what) => (log += what + ' ');
</script>

<box class="relative w-full h-full">
	<text objectName="log" class="absolute left-2 top-2 text-xs">{log}</text>
	<box objectName="bar" class="absolute left-10 top-16 flex items-center w-80 h-12 px-3 gap-3" onpointerdown={() => say('bar:down')} onclick={() => say('bar')}>
		<button objectName="button" class="w-14 h-8 hover:bg-red-500" onclick={() => say('button')} ondblclick={() => say('twice')}></button>
		<input objectName="field" class="w-24 h-8 bg-muted" />
		<text objectName="label" class="text-xs">Label</text>
	</box>
</box>
