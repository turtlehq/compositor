<script>
  import { Content } from '../../bits/navigation-menu/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from './classes.js'
  import { getViewportSetting } from './context.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()

  const setting = getViewportSetting()
</script>

<Content bind:ref class={cn('flex flex-col w-56 p-1.5', !setting.viewport && `absolute left-0 top-10 z-50 ${PANEL}`, className)} {...rest} />
