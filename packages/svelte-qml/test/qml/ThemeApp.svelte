<script>
	import { getTheme, setTheme } from '#platform';

	let named = $state(true);
	const actions = {
		light: () => setTheme({ scheme: 'light' }),
		follow: () => setTheme({ scheme: 'system' }),
		own: () => setTheme({ colors: { primary: '#fff', dark: { background: '#101010' } } }),
		off: () => setTheme({ system: false }),
		reset: () => setTheme({ scheme: 'system', colors: {}, system: true }),
		unname: () => (named = !named),
		tell: () => console.log('THEME', getTheme().scheme)
	};
</script>

<box objectName="page" class="flex flex-col bg-background">
	<text objectName="text" class="text-foreground">text</text>
	<box objectName="half" class="h-4 w-4 border bg-primary/50 border-border"></box>
	<box objectName="fixed" class="h-4 w-4 bg-zinc-800"></box>
	<box objectName="scheme" class="h-4 w-4 bg-red-500 dark:bg-blue-500"></box>
	<box objectName="sometimes" class={['h-4 w-4', named && 'bg-primary']}></box>
	<box objectName="plain" class={['h-4 w-4 border', named && 'bg-blue-500 border-red-500 opacity-50 rounded-lg']}></box>
	<text objectName="plainText" class={named ? 'text-red-500 text-xl' : ''}>x</text>
	<button class="bg-primary text-primary-foreground"><text objectName="label">Save</text></button>
	<input objectName="input" class="h-8 w-20 bg-card text-foreground placeholder-muted-foreground" placeholder="Name" />
	{#each Object.entries(actions) as [name, run]}
		<button objectName={name} onclick={run}><text>{name}</text></button>
	{/each}
</box>
