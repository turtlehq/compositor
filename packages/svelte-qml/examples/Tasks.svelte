<script>
  let nextId = 5
  let filter = $state('all')
  let draft = $state('')
  let items = $state([
    { id: 1, title: 'Svelte 5 custom renderer for QML', done: true },
    { id: 2, title: 'Tailwind utility mapper (tw.js)', done: true },
    { id: 3, title: 'Pure-JS CSS Flexbox layout engine', done: true },
    { id: 4, title: 'Add scrolling & native text input', done: false },
  ])

  let doneCount = $derived(items.filter((i) => i.done).length)
  let canAdd = $derived(draft.trim().length > 0)
  let visible = $derived(
    filter === 'active' ? items.filter((i) => !i.done) : filter === 'done' ? items.filter((i) => i.done) : items,
  )

  function toggle(id) {
    items = items.map((i) => (i.id === id ? { ...i, done: !i.done } : i))
  }

  function addTask() {
    const title = draft.trim()
    if (!title) return
    items = [...items, { id: nextId++, title, done: false }]
    draft = ''
  }

  function clearDone() {
    items = items.filter((i) => !i.done)
  }
</script>

<box class="flex flex-col flex-1 min-h-0 gap-3">
  <box class="flex items-center justify-between">
    <box class="flex items-center gap-1.5">
      {#each ['all', 'active', 'done'] as f (f)}
        <button
          class={[
            'flex items-center justify-center px-3 py-1 rounded-full border transition-colors duration-150',
            filter === f ? 'bg-blue-500 border-blue-400' : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800',
          ]}
          onclick={() => (filter = f)}>
          <text class={['text-xs font-medium', filter === f ? 'text-white' : 'text-zinc-400']}>{f}</text>
        </button>
      {/each}
    </box>

    <text class="text-zinc-400 text-xs font-medium">{doneCount} / {items.length} done</text>
  </box>

  <box class="flex flex-col flex-1 min-h-0 gap-1.5 overflow-y-auto">
    {#each visible as item (item.id)}
      <button
        class="shrink-0 flex items-center gap-3 px-3 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 transition-colors duration-150"
        onclick={() => toggle(item.id)}>
        <box
          class={[
            'flex items-center justify-center size-4 rounded border',
            item.done ? 'bg-emerald-500 border-emerald-400' : 'bg-zinc-950 border-zinc-600',
          ]}>
          {#if item.done}
            <text class="text-zinc-950 text-xs font-bold">✓</text>
          {/if}
        </box>
        <text class={['text-sm', item.done ? 'text-zinc-500 line-through' : 'text-zinc-200']}>
          {item.title}
        </text>
      </button>
    {/each}
  </box>

  <box class="flex items-center gap-2">
    <input
      class="flex-1 h-9 px-3 rounded-lg bg-zinc-900 border border-zinc-800 focus:border-blue-500 text-zinc-100 placeholder-zinc-500 text-xs transition-colors duration-150"
      value={draft}
      placeholder="Add a task…"
      oninput={(e) => (draft = e.target.value)}
      onkeydown={(e) => e.key === 'Enter' && addTask()} />
    <button
      class="flex items-center justify-center px-3.5 h-9 rounded-lg bg-blue-500 hover:bg-blue-400 disabled:opacity-40 transition-all duration-150 motion-safe:active:scale-[0.97]"
      disabled={!canAdd}
      onclick={addTask}>
      <text class="text-white text-xs font-semibold">Add</text>
    </button>
    <button
      class="flex items-center justify-center px-3 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 border border-zinc-700 transition-colors duration-150"
      disabled={doneCount === 0}
      onclick={clearDone}>
      <text class="text-zinc-300 text-xs font-medium">Clear</text>
    </button>
  </box>
</box>
