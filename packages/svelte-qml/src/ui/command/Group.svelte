<script>
  import { Group, GroupHeading, GroupItems } from '../../bits/command/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), heading = '', class: className = '', children = undefined, ...rest } = $props()
</script>

<Group bind:ref class={cn('p-1', className)} {...rest}>
  {#if heading}
    <GroupHeading class="flex px-2 py-1.5"><text class="text-xs font-medium text-muted-foreground">{heading}</text></GroupHeading>
  {/if}
  <GroupItems>{@render children?.()}</GroupItems>
</Group>
