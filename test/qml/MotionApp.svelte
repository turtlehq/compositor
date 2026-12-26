<script>
  import { Dialog, Switch } from '../../src/bits/index.js'
  let on = $state(false)
  let open = $state(false)
  let shown = $state(true)
</script>

<box class="flex h-full w-full flex-col gap-2 p-5">
  <box objectName="box" class={['h-5 w-5 bg-black transition-transform duration-200', on && 'translate-x-10 translate-y-5']}></box>
  <box objectName="plain" class={['h-5 w-5 bg-black', on && 'translate-x-10']}></box>
  {#if shown}
    <box objectName="reduce" class="h-5 w-5 bg-black opacity-100 motion-reduce:opacity-50"></box>
  {/if}
  <box objectName="switch"><Switch checked={on} /></box>
  <text objectName="go" onclick={() => (on = !on)}>go</text>
  <text objectName="open" onclick={() => (open = !open)}>open</text>
  <text objectName="hide" onclick={() => (shown = !shown)}>hide</text>
</box>
<Dialog.Root bind:open>
  <Dialog.Portal><Dialog.Content><text objectName="inside">Hello</text></Dialog.Content></Dialog.Portal>
</Dialog.Root>
