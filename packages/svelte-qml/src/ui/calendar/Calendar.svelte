<script>
  import { Root } from '../../bits/calendar/index.js'
  import { cn } from '../cn.js'
  import { CHOSEN, ROOT } from './look.js'
  import Months from './Months.svelte'

  let {
    ref = $bindable(null),
    value = $bindable(),
    placeholder = $bindable(),
    /** 'label' | 'dropdown' | 'dropdown-months' | 'dropdown-years' */
    captionLayout = 'label',
    buttonVariant = 'ghost',
    weekdayFormat = 'short',
    /** Instead of a day: `{ day, outsideMonth }` */
    day = undefined,
    class: className = '',
    ...rest
  } = $props()
</script>

<Root bind:ref bind:value bind:placeholder {weekdayFormat} class={cn(ROOT, className)} {...rest}>
  {#snippet children({ months, weekdays })}
    <Months {months} {weekdays} {captionLayout} {buttonVariant} {day} chosen={CHOSEN} />
  {/snippet}
</Root>
