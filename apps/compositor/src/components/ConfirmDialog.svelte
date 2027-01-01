<script>
  // Reusable confirmation dialog for destructive or multi-item actions.
  // Built on AlertDialog bits so focus is taken, Escape cancels, and outside
  // presses are ignored; the frosted plate mirrors SettingsDialog.
  import { AlertDialog } from '@turtle/svelte-qml/bits/index.js'
  import { buttonVariants } from '@turtle/svelte-qml/ui/button-variants.js'
  import GlassPlate from './GlassPlate.svelte'

  const DIALOG_WIDTH = 368
  const DIALOG_HEIGHT = 176

  let {
    open = $bindable(false),
    count = 1,
    title = '',
    description = '',
    confirmLabel = 'Close tabs',
    cancelLabel = 'Cancel',
    bounds = { width: 1440, height: 900 },
    wallpaperSrc = '',
    backdropNode = null,
    onConfirm = () => {},
    onCancel = () => {}
  } = $props()

  const heading = $derived(
    title || (count > 1 ? `Close ${count} tabs in this pane?` : 'Close this pane?')
  )
  const detail = $derived(
    description ||
      (count > 1
        ? 'All tabs in this pane will be removed from the workspace.'
        : 'This tab will be removed from the workspace.')
  )
  // The overlay centers the content; the frosted plate needs root-relative coords.
  const dialogX = $derived(Math.max(0, ((bounds?.width || 1440) - DIALOG_WIDTH) / 2))
  const dialogY = $derived(Math.max(0, ((bounds?.height || 900) - DIALOG_HEIGHT) / 2))
</script>

<AlertDialog.Root
  bind:open
  onOpenChange={(next) => {
    if (!next) onCancel()
  }}>
  <AlertDialog.Portal>
    <AlertDialog.Overlay
      objectName="confirm-close-catcher"
      class="flex w-full h-full items-center justify-center bg-background/60 backdrop-blur-[4px]">
      <AlertDialog.Content
        objectName="confirm-close-dialog"
        width={DIALOG_WIDTH}
        height={DIALOG_HEIGHT}
        onclick={(ev) => ev?.stopPropagation?.()}
        class="relative flex flex-col overflow-hidden rounded-[16px] border border-transparent bg-transparent text-foreground shadow-2xl outline-none">
        <GlassPlate
          x={dialogX}
          y={dialogY}
          {backdropNode}
          backdropX={dialogX}
          backdropY={dialogY}
          width={DIALOG_WIDTH}
          height={DIALOG_HEIGHT}
          rootWidth={bounds?.width || 1440}
          rootHeight={bounds?.height || 900}
          radius="rounded-[16px]"
          tint="bg-popover/76"
          src={wallpaperSrc}
          name="confirm-close-blur" />
        <box class="relative flex flex-col flex-1 min-h-0 min-w-0 w-full gap-1.5 p-4 rounded-[16px]">
          <AlertDialog.Title objectName="confirm-close-title" class="flex flex-col shrink-0">
            <text class="text-[15px] font-semibold leading-[20px] text-foreground">{heading}</text>
          </AlertDialog.Title>
          <AlertDialog.Description objectName="confirm-close-description" class="flex flex-col shrink-0">
            <text class="text-[12px] leading-[18px] text-muted-foreground">{detail}</text>
          </AlertDialog.Description>
          <box class="flex-1 min-h-0" />
          <box class="flex flex-row items-center justify-end gap-2 shrink-0">
            <AlertDialog.Cancel
              objectName="confirm-close-cancel"
              class={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <text class="text-xs font-medium">{cancelLabel}</text>
            </AlertDialog.Cancel>
            <AlertDialog.Action
              objectName="confirm-close-action"
              class={buttonVariants({ variant: 'destructive', size: 'sm' })}
              onclick={() => onConfirm()}>
              <text class="text-xs font-medium">{confirmLabel}</text>
            </AlertDialog.Action>
          </box>
        </box>
      </AlertDialog.Content>
    </AlertDialog.Overlay>
  </AlertDialog.Portal>
</AlertDialog.Root>
