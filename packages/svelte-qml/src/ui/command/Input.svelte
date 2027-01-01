<script>
  import { Input } from '../../bits/command/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<box class="flex shrink-0 h-9 items-center gap-2 px-3 border-b border-border">
  <icon name="search" class="size-4 shrink-0 text-muted-foreground" />
  <Input bind:ref bind:value class={cn('flex-1 min-w-0 h-8 bg-transparent text-sm text-popover-foreground placeholder-muted-foreground outline-none disabled:opacity-50', className)} {...rest} />
</box>
