<script>
  import Counter from './Counter.svelte'
  import FlexPlayground from './FlexPlayground.svelte'
  import Stopwatch from './Stopwatch.svelte'
  import Tasks from './Tasks.svelte'
  import EffectsGrid from './EffectsGrid.svelte'
  import Primitives from './Primitives.svelte'
  import Bits from './Bits.svelte'

  const tabs = [
    { id: 'counter', label: 'Counter' },
    { id: 'flex', label: 'Flexbox' },
    { id: 'stopwatch', label: 'Stopwatch' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'effects', label: 'FX' },
    { id: 'primitives', label: 'Primitives' },
    { id: 'bits', label: 'Bits' },
  ]

  let active = $state('counter')
</script>

<box class="flex flex-col w-full h-full min-h-0 p-5 gap-4">
  <box class="flex items-start justify-between gap-3">
    <box class="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800 flex-1 min-w-0">
      {#each tabs as tab (tab.id)}
        <button
          class={[
            'flex items-center justify-center px-3 py-1.5 rounded-md transition-colors duration-150',
            active === tab.id ? 'bg-zinc-700' : 'bg-transparent hover:bg-zinc-800',
          ]}
          onclick={() => active = tab.id}>
          <text class={['text-xs font-medium', active === tab.id ? 'text-white' : 'text-zinc-400']}>
            {tab.label}
          </text>
        </button>
      {/each}
    </box>

    <text class="text-zinc-500 text-xs shrink-0 pt-1.5">svelte-qml</text>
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
    {:else}
      <Bits />
    {/if}
  </box>
</box>
