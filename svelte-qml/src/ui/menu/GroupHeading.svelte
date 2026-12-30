<script>
  import { GroupHeading } from '../../bits/menu/parts.js'
  import { cn } from '../cn.js'
  import { HEADING } from './classes.js'

  let { ref = $bindable(null), inset = false, class: className = '', ...rest } = $props()
</script>

<GroupHeading bind:ref class={cn('flex', HEADING, inset && 'pl-8', className)} {...rest} />
