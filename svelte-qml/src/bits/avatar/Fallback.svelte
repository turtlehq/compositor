<script>
  import Part from '../Part.svelte'
  import { avatarContext } from './context.js'

  let { ref = $bindable(null), child = undefined, children = undefined, ...rest } = $props()

  const avatar = avatarContext.get()
  let own = $derived({ 'data-status': avatar.status, 'data-avatar-fallback': '', ...rest })
</script>

{#if avatar.status !== 'loaded'}
  <Part bind:ref props={own} {child} {children} />
{/if}
