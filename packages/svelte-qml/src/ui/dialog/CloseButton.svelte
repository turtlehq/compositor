<script>
  // The × in the corner of a dialog or sheet.
  import { Close } from '../../bits/dialog/index.js'
  import { PRESS_ICON_MOTION } from '../../bits/mount-motion.js'
  import { INLINE_ICON_BUTTON } from '../../bits/surface-layout.js'
  import { cn } from '../cn.js'

  let { class: className = '', ...rest } = $props()
</script>

<Close aria-label="Close" class={cn(INLINE_ICON_BUTTON, 'size-6 rounded-md bg-secondary hover:bg-secondary/80', PRESS_ICON_MOTION, className)} {...rest}>
  <icon name="x" class="size-3.5 text-secondary-foreground" />
</Close>
