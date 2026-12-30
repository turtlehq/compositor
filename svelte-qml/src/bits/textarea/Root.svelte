<script>
  import { createAttachmentKey } from 'svelte/attachments'
  import { bindRefAttach, withAttachment } from '../bind-ref.js'

  let { ref = $bindable(null), value = $bindable(''), oninput = undefined, child = undefined, ...rest } = $props()

  const refKey = createAttachmentKey()
  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let own = $derived(
    withAttachment(
      {
        ...rest,
        'data-textarea-root': '',
        value,
        oninput: (event) => {
          value = event.target.value
          oninput?.(event)
        },
      },
      refKey,
      attachRef,
    ),
  )
</script>

{#if child}
  {@render child({ props: own })}
{:else}
  <textarea {...own} />
{/if}
