<script>
  import { GroupHeading } from '../../bits/select/index.js'
  import { cn } from '../cn.js'
  import { HEADING } from '../menu/classes.js'

  let { ref = $bindable(null), inset = false, class: className = '', ...rest } = $props()
</script>

<GroupHeading bind:ref class={cn('flex', HEADING, 'text-muted-foreground font-normal', inset && 'pl-8', className)} {...rest} />
