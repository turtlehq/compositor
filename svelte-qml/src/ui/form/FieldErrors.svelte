<script>
  import Part from '../Part.svelte'
  import { formFieldContext } from './context.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
  const field = formFieldContext.get()
</script>

{#if field.errors.length > 0}
  <Part bind:ref id={field.errorId} role="alert" base="flex flex-col gap-1" class={className} {...rest}>
    {#each field.errors as msg (msg)}
      <text class="text-xs font-medium text-destructive">{msg}</text>
    {/each}
  </Part>
{/if}

