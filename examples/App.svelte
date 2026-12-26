<script>
  import { setTheme } from '#platform'
  import Counter from './Counter.svelte'
  import FlexPlayground from './FlexPlayground.svelte'
  import Stopwatch from './Stopwatch.svelte'
  import Tasks from './Tasks.svelte'
  import EffectsGrid from './EffectsGrid.svelte'
  import Primitives from './Primitives.svelte'
  import Bits from './Bits.svelte'
  import Glass from './Glass.svelte'
  import Sidebar from './Sidebar.svelte'

  const tabs = [
    { id: 'counter', label: 'Counter' },
    { id: 'flex', label: 'Flexbox' },
    { id: 'stopwatch', label: 'Stopwatch' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'effects', label: 'FX' },
    { id: 'primitives', label: 'Primitives' },
    { id: 'bits', label: 'Bits' },
    { id: 'glass', label: 'Glass' },
    { id: 'sidebar', label: 'Sidebar' },
  ]

  let active = $state('counter')

  // These use color names and follow the system. The others have fixed colors, for a dark page.
  $effect.pre(() => {
    setTheme({ scheme: ['bits', 'glass', 'sidebar'].includes(active) ? 'system' : 'dark' })
  })
</script>

<box class="flex flex-col w-full h-full min-h-0 p-5 gap-4 bg-background">
  <box class="flex items-start justify-between gap-3">
    <box class="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-muted border border-border flex-1 min-w-0">
      {#each tabs as tab (tab.id)}
        <button
          class={[
            'flex items-center justify-center px-3 py-1.5 rounded-md transition-colors duration-150',
            active === tab.id ? 'bg-background dark:bg-input' : 'bg-transparent hover:bg-background/50 dark:hover:bg-input/50',
          ]}
          onclick={() => active = tab.id}>
          <text class={['text-xs font-medium', active === tab.id ? 'text-foreground' : 'text-muted-foreground']}>
            {tab.label}
          </text>
        </button>
      {/each}
    </box>

    <text class="text-muted-foreground text-xs shrink-0 pt-1.5">svelte-qml</text>
  </box>

  <divider />

  <box class="flex flex-col flex-1 min-h-0">
    {#if active === 'counter'}
      <Counter />
    {:else if active === 'flex'}
      <FlexPlayground />
    {:else if active === 'stopwatch'}
      <Stopwatch />
    {:else if active === 'tasks'}
      <Tasks />
    {:else if active === 'effects'}
      <EffectsGrid />
    {:else if active === 'primitives'}
      <box class="flex flex-col flex-1 min-h-0 overflow-y-auto">
        <Primitives />
      </box>
    {:else if active === 'glass'}
      <Glass />
    {:else if active === 'sidebar'}
      <Sidebar />
    {:else}
      <Bits />
    {/if}
  </box>
</box>
