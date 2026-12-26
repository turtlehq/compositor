<script>
  import { getToastContext } from './context.svelte.js'
  import Root from './Root.svelte'

  let { class: className = '' } = $props()
  const ctx = getToastContext()
</script>

<portal>
  <box
    class={['flex flex-col justify-end items-end gap-2 p-4 pointer-events-none', 'w-full h-full', className]}
    role="region"
    aria-label="Notifications">
    {#each ctx.toasts as record (record.id)}
      <Root toast={record} />
    {/each}
  </box>
</portal>
