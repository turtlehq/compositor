<script>
  import { untrack } from 'svelte'
  import { createAttachmentKey } from 'svelte/attachments'
  import { loadImage } from '#platform'
  import { bindRefAttach, withAttachment } from '../bind-ref.js'
  import { avatarContext } from './context.js'

  let { ref = $bindable(null), src, alt = undefined, child = undefined, ...rest } = $props()

  const avatar = avatarContext.get()
  const refKey = createAttachmentKey()
  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  $effect(() => {
    const picture = src
    return untrack(() => {
      if (!picture) return avatar.setStatus('error')
      avatar.setStatus('loading')
      let timer
      const stop = loadImage(picture, (ok) => {
        if (ok && avatar.delayMs > 0) timer = setTimeout(() => avatar.setStatus('loaded'), avatar.delayMs)
        else avatar.setStatus(ok ? 'loaded' : 'error')
      })
      return () => {
        clearTimeout(timer)
        stop()
      }
    })
  })

  let own = $derived(
    withAttachment(
      {
        src,
        alt,
        'aria-label': alt,
        'data-status': avatar.status,
        'data-avatar-image': '',
        ...rest,
      },
      refKey,
      attachRef,
    ),
  )
</script>

{#if avatar.status === 'loaded'}
  {#if child}{@render child({ props: own })}{:else}<image {...own} />{/if}
{/if}
