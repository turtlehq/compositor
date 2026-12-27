<script>
  import { Calendar, Popover, Toast } from '../../src/bits/index.js'
  import { PRESS_ICON_MOTION } from '../../src/bits/mount-motion.js'
  import { Dialog } from '../../src/ui/index.js'
  import { Switch } from '../../src/ui/index.js'
  let on = $state(false)
  let open = $state(false)
  let shown = $state(true)
  let corner = $state('start')
  let low = $state(false)
  let behind = $state(0)
</script>

<box class="relative flex h-full w-full flex-col gap-2 p-5">
  <box objectName="box" class={['h-5 w-5 bg-black transition-transform duration-200', on && 'translate-x-10 translate-y-5']}></box>
  <box objectName="plain" class={['h-5 w-5 bg-black', on && 'translate-x-10']}></box>
  {#if shown}
    <box objectName="reduce" class="h-5 w-5 bg-black opacity-100 motion-reduce:opacity-50"></box>
  {/if}
  <box objectName="switch"><Switch checked={on} /></box>
  <text objectName="go" onclick={() => (on = !on)}>go</text>
  <text objectName="open" onclick={() => (open = !open)}>open</text>
  <text objectName="low" onclick={() => (low = !low)}>low</text>
  <text objectName="end" onclick={() => (corner = 'end')}>end</text>
  <text objectName="hide" onclick={() => (shown = !shown)}>hide</text>
  <box class={['absolute left-40', low ? 'bottom-2' : 'top-5']}>
    <Popover.Root align={corner}>
      <Popover.Trigger>
        {#snippet child({ props, attachTrigger })}
          <button objectName="pop" {...props} {@attach attachTrigger} class="h-6 w-20 bg-black"></button>
        {/snippet}
      </Popover.Trigger>
      <Popover.Portal><Popover.Content><box objectName="popped" class="h-20 w-32"></box></Popover.Content></Popover.Portal>
    </Popover.Root>
  </box>
  <box class="absolute left-40 top-60 w-48" objectName="month"><Calendar.Root><Calendar.Header /></Calendar.Root></box>
  <box class="absolute left-40 top-24 h-24 w-40 bg-gray-300" onclick={() => behind++}><text objectName="behind">{behind}</text></box>
  <button objectName="shrinks" class="absolute left-5 top-72 h-6 w-10 bg-black active:scale-90" onclick={() => behind++}></button>
  <Toast.Provider duration={0}>
    <box objectName="toast" class="absolute left-5 top-80"><Toast.Publish title="Saved" class="h-6 w-10 bg-black" /></box>
    <Toast.Viewport />
  </Toast.Provider>
</box>
<Dialog.Root bind:open>
  <Dialog.Content showCloseButton={false}><box objectName="close"><Dialog.Close class={['size-6', PRESS_ICON_MOTION]} /></box><text objectName="inside">Hello</text></Dialog.Content>
</Dialog.Root>
