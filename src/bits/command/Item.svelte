<script>
  // Put it right in a List, Viewport or GroupItems: results are sorted there.
  import { untrack } from 'svelte'
  import { textOf } from '#platform'
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { commandContext, commandGroupContext } from './command.svelte.js'

  let {
    ref = $bindable(null),
    id = uniqueId('command-item'),
    /** What is searched, and what Root's value is while it is marked. Without it, its text. */
    value = '',
    /** More words to find it by. */
    keywords = [],
    disabled = false,
    forceMount = false,
    onSelect = undefined,
    class: className = '',
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const command = commandContext.get()
  const group = commandGroupContext.find()
  let text = $state('')
  const read = (node) => (node ? textOf(node) : '')
  const entry = {
    get id() {
      return id
    },
    node: null,
    group,
    // Text can land after the item is on the page. Read it live until then, or
    // Down skips this item and marks the next one that already has a name.
    value: () => (value || text || read(entry.node)).trim(),
    keywords: () => keywords,
    disabled: () => disabled,
    forced: () => forceMount,
    choose: () => onSelect?.(),
  }
  let own = $derived(entry.value())
  let marked = $derived(command.props.value === own && own !== '')
  $effect(() => {
    const remove = untrack(() => command.add(entry))
    return () => untrack(remove)
  })

  function attach(node) {
    entry.node = node
    const next = read(node)
    if (next) text = next
    // Its text is only now being put in it.
    queueMicrotask(() => {
      if (entry.node === node) text = textOf(node)
    })
    return () => {
      if (entry.node === node) entry.node = null
    }
  }

  let props = $derived({
    ...mergeProps(
      {
        id,
        role: 'option',
        'aria-selected': marked,
        'aria-disabled': disabled ? true : undefined,
        'data-value': own,
        'data-group': group?.value,
        'data-selected': flag(marked),
        'data-disabled': flag(disabled),
        'data-command-item': '',
        onpointermove: (event) => command.point(entry, event),
        onclick: (event) => command.choose(entry, event),
      },
      rest,
    ),
    order: command.orderOf(entry),
    class: ['shrink-0', className],
  })
</script>

{#if command.shows(entry)}
  <Part bind:ref {props} {attach} told={{ selected: marked }} {child} {children} />
{/if}
