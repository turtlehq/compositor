<script>
  // Given to the Viewport to show, if there is one.
  import { navigationItemContext } from './navigation-menu.svelte.js'
  import Panel from './Panel.svelte'

  let { ref = $bindable(null), ...rest } = $props()

  const item = navigationItemContext.get()
  $effect.pre(() => {
    item.panel = {
      get props() {
        return rest
      },
      get ref() {
        return ref
      },
      set ref(node) {
        ref = node
      },
    }
    return () => (item.panel = null)
  })
</script>

{#if !item.nav.viewport}
  <Panel {item} bind:ref {...rest} />
{/if}
