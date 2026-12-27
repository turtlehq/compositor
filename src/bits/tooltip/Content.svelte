<script>
  import PopupContent from '../popup/Content.svelte'
  import { mergeProps } from '../merge-props.js'
  import { tooltipContext } from './tooltip.svelte.js'

  let { ref = $bindable(null), side = 'top', class: className = '', ...rest } = $props()

  const tooltip = tooltipContext.get()
  // The pointer goes through one it can't rest on.
  let through = $derived(tooltip.option('disableHoverableContent') && 'pointer-events-none')
  let own = $derived(
    mergeProps(
      {
        role: 'tooltip',
        'data-state': tooltip.state,
        // A press closes what is under it, as if the tooltip weren't there.
        interactOutsideBehavior: 'defer-otherwise-ignore',
        onpointerenter: () => tooltip.stay(),
        onpointerleave: () => tooltip.cross(),
      },
      rest,
    ),
  )
</script>

<PopupContent bind:ref popup={tooltip.popup} {side} onDismiss={() => tooltip.close()} class={[through, className]} {...own} />
