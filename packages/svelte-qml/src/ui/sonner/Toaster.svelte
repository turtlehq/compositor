<script>
  import { cn } from '../cn.js'
  import { getToasts, setDefaultDuration } from './state.svelte.js'
  import ToastItem from './ToastItem.svelte'

  const POS = {
    'top-left': 'justify-start items-start',
    'top-center': 'justify-start items-center',
    'top-right': 'justify-start items-end',
    'bottom-left': 'justify-end items-start',
    'bottom-center': 'justify-end items-center',
    'bottom-right': 'justify-end items-end',
  }

  let { position = 'bottom-right', duration = 4000, closeButton = false, class: className = '' } = $props()

  $effect(() => {
    setDefaultDuration(duration)
  })
</script>

<portal>
  <!-- `enabled` is for Qt, where pointer-events-none would also switch off the toasts inside. -->
  <box
    enabled={true}
    role="region"
    aria-label="Notifications"
    class={cn('flex flex-col gap-2 p-4 pointer-events-none w-full h-full', POS[position] ?? POS['bottom-right'], className)}>
    {#each getToasts() as item (item.id)}
      <ToastItem {item} {closeButton} />
    {/each}
  </box>
</portal>

