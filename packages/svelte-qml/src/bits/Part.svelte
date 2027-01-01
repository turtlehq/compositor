<script>
  // One element of a component. `child` draws it instead, given everything it needs in
  // `props`, attachments included: `{#snippet child({ props })}<box {...props} />{/snippet}`.
  import { createAttachmentKey } from 'svelte/attachments'
  import { bindRefAttach, withAttachment } from './bind-ref.js'

  let {
    as = 'box',
    ref = $bindable(null),
    props,
    attach = undefined,
    /** What the snippets are told, such as `{ checked }`. */
    told = {},
    child = undefined,
    children = undefined,
  } = $props()

  const refKey = createAttachmentKey()
  const attachKey = createAttachmentKey()
  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let all = $derived(withAttachment(withAttachment(props, refKey, attachRef), attachKey, attach))
</script>

{#if child}
  {@render child({ props: all, ...told })}
{:else if as === 'button'}
  <button {...all}>{@render children?.(told)}</button>
{:else if as === 'label'}
  <label {...all}>{@render children?.(told)}</label>
{:else}
  <box {...all}>{@render children?.(told)}</box>
{/if}
