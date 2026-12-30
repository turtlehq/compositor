<script>
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { commandContext, commandGroupContext } from './command.svelte.js'

  let { ref = $bindable(null), value = undefined, forceMount = false, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const command = commandContext.get()
  const fallback = uniqueId('command-group')
  let headingId = $state()
  let title = $state('')
  const group = {
    heading: null,
    forced: () => forceMount,
    get value() {
      return value ?? (title || fallback)
    },
    get headingId() {
      return headingId
    },
    setHeading(id, text) {
      headingId = id
      title = text
    },
  }
  commandGroupContext.set(group)

  let own = $derived({
    role: 'presentation',
    'data-value': group.value,
    'data-command-group': '',
    ...rest,
    order: command.orderOfGroup(group),
    class: ['flex flex-col shrink-0', className, !command.showsGroup(group) && 'hidden'],
  })
</script>

<Part bind:ref props={own} {child} {children} />
