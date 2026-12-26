<script>
  import { SURFACE_BODY, SURFACE_CAPTION } from '../src/bits/surface-layout.js'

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
  ]

  let showPortal = $state(false)

  const scrollItems = Array.from({ length: 20 }, (_, i) => ({
    id: i,
    label: `Scroll item ${i + 1}`,
  }))
</script>

<box class="flex flex-col flex-1 gap-4">
  <!-- Section: Icons -->
  <box class="flex flex-col gap-2">
    <text class="text-zinc-300 text-sm font-semibold">{'<icon>'} — Lucide icons</text>
    <box class="flex flex-wrap gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
      {#each icons as ic (ic.name)}
        <box class="flex flex-col items-center gap-1.5 w-14">
          <icon name={ic.name} class="size-5 text-zinc-400" />
          <text class={['text-zinc-500 text-[9px]', SURFACE_CAPTION]}>{ic.label}</text>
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
      onclick={() => (showPortal = !showPortal)}>
      <text class="text-white text-sm font-medium">
        {showPortal ? 'Close portal' : 'Open portal'}
      </text>
    </button>

    {#if showPortal}
      <portal>
        <box class="absolute flex items-center justify-center inset-0 bg-black/60">
          <box class="flex flex-col gap-3 p-5 w-72 rounded-xl bg-zinc-900 border border-zinc-700">
            <text class="text-white text-base font-semibold">Portal overlay</text>
            <text class={[SURFACE_BODY, 'text-sm']}>
              This box is rendered in a root overlay layer via {'<portal>'}, above all other content.
            </text>
            <button
              class="flex items-center justify-center h-9 rounded-lg bg-zinc-700 hover:bg-zinc-600 transition-colors duration-150"
              onclick={() => (showPortal = false)}>
              <text class="text-zinc-200 text-sm font-medium">Dismiss</text>
            </button>
          </box>
        </box>
      </portal>
    {/if}
  </box>

  <!-- Section: Typography -->
  <box class="flex flex-col gap-2">
    <text class="text-zinc-300 text-sm font-semibold">Typography scale</text>
    <box class="flex flex-col gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
      <text class="text-white text-2xl font-bold">Heading — text-2xl</text>
      <text class="text-zinc-200 text-xl font-semibold">Subheading — text-xl</text>
      <text class="text-zinc-300 text-lg">Body large — text-lg</text>
      <text class="text-zinc-300 text-base">Body — text-base</text>
      <text class="text-zinc-400 text-sm">Secondary — text-sm</text>
      <text class="text-zinc-500 text-xs">Caption — text-xs</text>
    </box>
  </box>

  <!-- Section: Color swatches -->
  <box class="flex flex-col gap-2">
    <text class="text-zinc-300 text-sm font-semibold">Zinc palette</text>
    <box class="flex gap-2 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
      {#each [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as shade}
        <box class="flex flex-col items-center gap-1">
          <box class={`w-8 h-8 rounded bg-zinc-${shade}`} />
          <text class="text-zinc-500 text-[9px]">{shade}</text>
        </box>
      {/each}
    </box>
  </box>

  <!-- Section: Buttons -->
  <box class="flex flex-col gap-2">
    <text class="text-zinc-300 text-sm font-semibold">Button variants</text>
    <box class="flex flex-wrap gap-2 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
      <button class="flex items-center justify-center h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-500">
        <text class="text-white text-sm font-medium">Primary</text>
      </button>
      <button class="flex items-center justify-center h-9 px-4 rounded-lg bg-zinc-700 hover:bg-zinc-600">
        <text class="text-zinc-200 text-sm font-medium">Secondary</text>
      </button>
      <button class="flex items-center justify-center h-9 px-4 rounded-lg border border-zinc-600 hover:bg-zinc-800">
        <text class="text-zinc-300 text-sm font-medium">Outline</text>
      </button>
      <button class="flex items-center justify-center h-9 px-4 rounded-lg hover:bg-zinc-800">
        <text class="text-zinc-400 text-sm font-medium">Ghost</text>
      </button>
      <button class="flex items-center justify-center h-9 px-4 rounded-lg bg-red-600 hover:bg-red-500">
        <text class="text-white text-sm font-medium">Destructive</text>
      </button>
    </box>
  </box>

  <!-- Section: Inputs -->
  <box class="flex flex-col gap-2">
    <text class="text-zinc-300 text-sm font-semibold">Form elements</text>
    <box class="flex flex-col gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
      <box class="flex flex-col gap-1">
        <text class="text-zinc-400 text-xs">Text input</text>
        <input
          class="h-9 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm"
          placeholder="Type something..." />
      </box>
      <box class="flex flex-col gap-1">
        <text class="text-zinc-400 text-xs">Textarea</text>
        <textarea
          class="h-20 px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm"
          placeholder="Multi-line input..." />
      </box>
    </box>
  </box>

  <!-- Section: Spacing & Layout -->
  <box class="flex flex-col gap-2">
    <text class="text-zinc-300 text-sm font-semibold">Flex layout patterns</text>
    <box class="flex flex-col gap-3 p-3 rounded-lg bg-zinc-900 border border-zinc-800">
      <box class="flex gap-2">
        {#each [1, 2, 3, 4] as n}
          <box class="flex-1 flex items-center justify-center h-10 rounded bg-zinc-800 border border-zinc-700">
            <text class="text-zinc-400 text-xs">flex-1</text>
          </box>
        {/each}
      </box>
      <box class="flex items-center justify-between">
        <text class="text-zinc-400 text-xs">justify-between</text>
        <box class="flex gap-1">
          <box class="w-6 h-6 rounded bg-zinc-700" />
          <box class="w-6 h-6 rounded bg-zinc-700" />
          <box class="w-6 h-6 rounded bg-zinc-700" />
        </box>
      </box>
      <box class="flex items-center gap-3">
        <box class="w-10 h-10 rounded-full bg-zinc-700" />
        <box class="flex flex-col gap-0.5">
          <text class="text-zinc-200 text-sm font-medium">User avatar + text</text>
          <text class="text-zinc-500 text-xs">Common flex pattern</text>
        </box>
      </box>
    </box>
  </box>
</box>
