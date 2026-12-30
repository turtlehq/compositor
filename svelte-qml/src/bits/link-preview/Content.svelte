<script>
  import PopupContent from '../popup/Content.svelte'
  import { mergeProps } from '../merge-props.js'
  import { linkPreviewContext } from './context.js'

  let { ref = $bindable(null), side = 'top', ...rest } = $props()

  const preview = linkPreviewContext.get()
  let own = $derived(mergeProps({ onpointerenter: preview.enter, onpointerleave: preview.leave }, rest))
</script>

<PopupContent bind:ref popup={preview.popup} {side} onDismiss={preview.close} {...own} />
