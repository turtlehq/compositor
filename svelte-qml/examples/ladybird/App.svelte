<script>
  // Spike: Ladybird's chrome tab strip as a Svelte component rendered to Qt Quick
  // items through svelte-qml. `bridge` is the host's QmlTabStrip QObject (or a
  // QtObject mock in the browser/preview), exposing titles, current and select().
  import { fromQml } from '../../src/from-qml.js'

  let { bridge = null } = $props()

  const titles = fromQml(bridge, 'titles', ['New Tab'])
  const current = fromQml(bridge, 'current', 0)

  function select(index) {
    if (index === $current) return
    bridge?.select?.(index)
  }
</script>

<box class="flex flex-col w-full h-full min-h-0 bg-[#16161a] border-r border-[#26262d]">
  <box class="flex items-center justify-between h-9 px-3 shrink-0">
    <text class="text-[11px] font-semibold tracking-[0.08em] text-[#7d7d89] uppercase">Tabs</text>
    <box class="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-md bg-[#202027] border border-[#2f2f38]">
      <text class="text-[11px] font-medium text-[#9a9aa5]">{$titles.length}</text>
    </box>
  </box>

  <box class="flex flex-col flex-1 min-h-0 gap-1 px-2 pb-2 overflow-y-auto">
    {#each $titles as title, index (index)}
      <button
        class={[
          'flex items-center gap-2.5 w-full h-8 px-2.5 shrink-0 rounded-lg border text-left',
          'transition-colors duration-100',
          index === $current
            ? 'bg-[#262633] border-[#3a3a4c]'
            : 'bg-transparent border-transparent hover:bg-[#1e1e25]'
        ]}
        aria-label={title}
        onclick={() => select(index)}>
        <box class={[
          'flex items-center justify-center w-4 h-4 shrink-0 rounded-[5px]',
          index === $current ? 'bg-[#34507a]' : 'bg-[#222229]'
        ]}>
          <text class={[
            'text-[9px] font-semibold',
            index === $current ? 'text-[#cfe0ff]' : 'text-[#6f6f7a]'
          ]}>{index + 1}</text>
        </box>
        <text class={[
          'flex-1 min-w-0 truncate text-[12.5px]',
          index === $current ? 'text-[#ececf1]' : 'text-[#a3a3ad]'
        ]}>{title}</text>
      </button>
    {/each}
  </box>
</box>
