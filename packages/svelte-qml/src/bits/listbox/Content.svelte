<script>
  import { untrack } from 'svelte'
  import { focus, keepFocus } from '#platform'
  import PopupContent from '../popup/Content.svelte'
  import { mergeProps } from '../merge-props.js'
  import { listboxContext } from './listbox.svelte.js'

  let { ref = $bindable(null), loop = undefined, class: className = '', ...rest } = $props()

  const list = listboxContext.get()
  const { popup } = list

  $effect(() => {
    list.loop = loop ?? list.rootLoop
  })

  // Once it has its place, so there is something to scroll.
  let started = false
  $effect(() => {
    popup.place
    if (!popup.open || !popup.content) return void (started = false)
    if (started) return
    started = true
    queueMicrotask(() => untrack(() => list.start()))
  })

  let props = $derived(
    mergeProps(
      {
        role: 'listbox',
        'aria-multiselectable': list.multiple ? true : undefined,
        // A press on it takes the focus from what opened it. Give it back.
        onclick: () => focus(list.owner, { preventScroll: true }),
      },
      rest,
    ),
  )
</script>

<PopupContent bind:ref {popup} {...props} class={['flex flex-col', className]} attach={keepFocus} getInside={() => [list.owner, list.button]} />
