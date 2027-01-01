<script>
  let running = $state(false)
  let elapsedMs = $state(0)
  let laps = $state([])

  $effect(() => {
    if (!running) return
    const id = setInterval(() => {
      elapsedMs += 50
    }, 50)
    return () => clearInterval(id)
  })

  function format(ms) {
    const mins = Math.floor(ms / 60000)
    const secs = Math.floor((ms % 60000) / 1000)
    const tenths = Math.floor((ms % 1000) / 100)
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
  }

  function toggle() {
    running = !running
  }

  function lap() {
    laps = [{ id: laps.length + 1, time: format(elapsedMs) }, ...laps.slice(0, 4)]
  }

  function reset() {
    running = false
    elapsedMs = 0
    laps = []
  }
</script>

<box class="flex flex-col flex-1 gap-4">
  <box class="flex flex-col items-center justify-center py-6 rounded-xl bg-zinc-900 border border-zinc-800 gap-1">
    <text class="text-white text-4xl font-semibold font-mono tracking-wider">{format(elapsedMs)}</text>
    <text class={['text-xs font-medium', running ? 'text-emerald-400' : 'text-zinc-500']}>
      {running ? 'RUNNING' : 'PAUSED'}
    </text>
  </box>

  <box class="flex items-center gap-2">
    <button
      class={[
        'flex flex-1 items-center justify-center h-10 rounded-lg transition-all duration-150 motion-safe:active:scale-[0.97]',
        running ? 'bg-amber-500 hover:bg-amber-400' : 'bg-emerald-500 hover:bg-emerald-400',
      ]}
      onclick={toggle}>
      <text class="text-zinc-950 text-sm font-semibold">{running ? 'Pause' : 'Start'}</text>
    </button>

    <button
      class="flex items-center justify-center w-20 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 transition-colors duration-150"
      onclick={lap}>
      <text class="text-zinc-200 text-sm font-medium">Lap</text>
    </button>

    <button
      class="flex items-center justify-center w-20 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 transition-colors duration-150"
      onclick={reset}>
      <text class="text-zinc-400 text-sm font-medium">Reset</text>
    </button>
  </box>

  <box class="flex flex-col gap-1.5">
    {#each laps as item (item.id)}
      <box class="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800">
        <text class="text-zinc-400 text-xs font-medium">Lap {item.id}</text>
        <text class="text-zinc-200 text-xs font-semibold">{item.time}</text>
      </box>
    {/each}
  </box>
</box>
