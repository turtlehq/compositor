<script>
  import { untrack } from 'svelte'
  import { createMessageScrollerState } from './state.svelte.js'
  import { messageScrollerContext } from './context.js'

  let { autoScroll = false, children = undefined } = $props()

  // Created during component init so runes in state.svelte.js are valid.
  messageScrollerContext.set(untrack(() => createMessageScrollerState({ autoScroll })))
</script>

{@render children?.()}