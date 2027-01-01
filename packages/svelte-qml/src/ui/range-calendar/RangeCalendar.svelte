<script>
  import { Root } from '../../bits/range-calendar/index.js'
  import { RANGE, ROOT } from '../calendar/look.js'
  import Months from '../calendar/Months.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    value = $bindable(),
    placeholder = $bindable(),
    captionLayout = 'label',
    buttonVariant = 'ghost',
    weekdayFormat = 'short',
    day = undefined,
    class: className = '',
    ...rest
  } = $props()
</script>

<Root bind:ref bind:value bind:placeholder {weekdayFormat} class={cn(ROOT, className)} {...rest}>
  {#snippet children({ months, weekdays })}
    <Months {months} {weekdays} {captionLayout} {buttonVariant} {day} chosen={RANGE} />
  {/snippet}
</Root>
