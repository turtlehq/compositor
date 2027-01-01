<script>
  // What tst_keys.qml presses keys on.
  import { registerDismissableLayer } from '../../src/bits/behaviors/dismissable.svelte.js'
  import { createFocusScope } from '../../src/bits/behaviors/focus-scope.svelte.js'

  let clicks = $state(0)
  let layers = $state(0)
  let around = $state(0)
  let entered = $state('')
  let late = $state({})
  let off = $state(false)
  let inserted = $state(false)

  function layer(node) {
    const close = registerDismissableLayer({ getContent: () => node, onDismiss: () => layers-- })
    const release = createFocusScope({ getContainer: () => node })
    return () => {
      close()
      release()
    }
  }
</script>

<box class="flex flex-col gap-1">
  <box class="flex flex-col gap-1" onkeydown={() => around++}>
    {#if inserted}<text objectName="inserted">New</text>{/if}
    <button objectName="plain" tabindex={0} onclick={() => clicks++}><text>Plain</text></button>
    <button objectName="listening" tabindex={0} onclick={() => clicks++} onkeydown={() => {}}><text>Listening</text></button>
    <button objectName="late" tabindex={0} onclick={() => clicks++} {...late}><text>Late</text></button>
    <button objectName="off" tabindex={0} disabled={off} onclick={() => clicks++}><text>Off</text></button>
    <button objectName="cancels" tabindex={0} onclick={() => clicks++} onkeydown={(e) => e.preventDefault()}><text>Cancels</text></button>
    <input
      objectName="field"
      class="h-6 w-40"
      onkeydown={(e) => {
        if (e.key === 'x') e.preventDefault()
        if (e.key === 'Enter') entered += '!'
      }} />
  </box>
  <button objectName="skipped" tabindex={-1}><text>Skipped</text></button>
  <!-- Outside that box: nothing around a layer listens for keys. -->
  {#each Array(layers) as _, i (i)}
    <box {@attach layer} class="flex flex-col">
      <button objectName={`first-${i}`} onclick={() => clicks++}><text>First</text></button>
      <input objectName={`field-${i}`} class="h-6 w-40" />
      <button objectName={`last-${i}`} tabindex={0}><text>Last</text></button>
    </box>
  {/each}
  <button objectName="open" onclick={() => layers++}><text>Open</text></button>
  <button objectName="listen" onclick={() => (late = { onkeydown: () => (entered += "?") })}><text>Listen</text></button>
  <button objectName="disable" onclick={() => (off = true)}><text>Disable</text></button>
  <button objectName="insert" class="outline-none" onclick={() => (inserted = true)}><text>Insert</text></button>
  <box objectName="scroller" class="h-10 overflow-y-auto">
    <box class="flex flex-col">
      <box class="h-40"></box>
      <button objectName="far"><text>Far</text></button>
    </box>
  </box>
  <text objectName="clicks">{clicks}</text>
  <text objectName="layers">{layers}</text>
  <text objectName="around">{around}</text>
  <text objectName="entered">{entered}</text>
</box>
