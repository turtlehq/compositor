<script>
  // Dialog and Alert dialog from src/bits, without a look. tst_dialogs.qml and
  // e2e/dialogs.spec.ts both do the same things to it.
  import { AlertDialog, Dialog, DropdownMenu, Select } from '../../src/bits/index.js'

  let open = $state(false)
  let inner = $state(false)
  let asking = $state(false)
  let log = $state('')
  let state = $derived(`open=${open} inner=${inner} asking=${asking} log=${log}`)
  const say = (what) => (log = log ? `${log},${what}` : what)
  const PANEL = 'absolute flex flex-col gap-1 p-2 bg-background border border-border'
</script>

{#snippet word(text)}<text class="text-foreground text-xs">{text}</text>{/snippet}

<box class="flex flex-col gap-2 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>
  <box class="flex gap-2">
    <Dialog.Root bind:open onOpenChange={(now) => say(now ? 'opened' : 'closed')} onOpenChangeComplete={(now) => say(now ? 'here' : 'gone')}>
      <Dialog.Trigger objectName="trigger" class="flex px-2 h-6">{@render word('Settings')}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay objectName="overlay" class="absolute inset-0 bg-black/50" />
        <Dialog.Content objectName="dialog" class={[PANEL, 'left-20 top-20 w-52']}>
          <Dialog.Title objectName="title">{@render word('Your settings')}</Dialog.Title>
          <Dialog.Description>{@render word('Change them here')}</Dialog.Description>
          <button objectName="first" class="flex h-6">{@render word('First')}</button>
          <Dialog.Root bind:open={inner}>
            <Dialog.Trigger objectName="more" class="flex h-6">{@render word('More')}</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay class="absolute inset-0" />
              <Dialog.Content objectName="inner" aria-label="More settings" class={[PANEL, 'left-24 top-24 w-40']}>
                <button objectName="deep" class="flex h-6">{@render word('Deep')}</button>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <Dialog.Close objectName="close" class="flex h-6">{@render word('Done')}</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <AlertDialog.Root bind:open={asking}>
      <AlertDialog.Trigger objectName="ask" class="flex px-2 h-6">{@render word('Delete')}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay objectName="dark" class="absolute inset-0 bg-black/50" />
        <AlertDialog.Content objectName="alert" class={[PANEL, 'left-20 top-20 w-52']}>
          <AlertDialog.Title>{@render word('Delete it?')}</AlertDialog.Title>
          <AlertDialog.Description>{@render word('It is gone for good')}</AlertDialog.Description>
          <AlertDialog.Cancel objectName="cancel" class="flex h-6">{@render word('Keep')}</AlertDialog.Cancel>
          <AlertDialog.Action objectName="action" class="flex h-6" onclick={() => say('deleted')}>{@render word('Delete')}</AlertDialog.Action>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
    <Dialog.Root>
      <Dialog.Trigger objectName="polite" class="flex px-2 h-6">{@render word('Polite')}</Dialog.Trigger>
      <!-- Inside others' roots, which are closed. -->
      <Select.Root type="single"><DropdownMenu.Root>
      <Dialog.Portal>
        <Dialog.Content
          objectName="stays"
          aria-label="Stays"
          class={[PANEL, 'left-20 top-20 w-52']}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onEscapeKeydown={(e) => (e.preventDefault(), say('escape'))}
          onInteractOutside={(e) => (e.preventDefault(), say('outside'))}>
          <Dialog.Close objectName="leave" class="flex h-6">{@render word('Leave')}</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
      </DropdownMenu.Root></Select.Root>
    </Dialog.Root>
  </box>
  <button objectName="behind" class="flex px-2 h-6" onclick={() => say('behind')}>{@render word('Behind')}</button>
</box>
