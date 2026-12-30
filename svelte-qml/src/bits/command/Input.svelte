<script>
  import { flushSync } from 'svelte'
  import { createAttachmentKey } from 'svelte/attachments'
  import { focus } from '#platform'
  import Input from '../input/Root.svelte'
  import { withAttachment } from '../bind-ref.js'
  import { uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { commandContext } from './command.svelte.js'

  let { ref = $bindable(null), id = uniqueId('command-input'), value = $bindable(''), autofocus = false, child = undefined, ...rest } = $props()

  const command = commandContext.get()
  const key = createAttachmentKey()

  function attach(node) {
    const search = () => value
    command.input = search
    if (autofocus) queueMicrotask(() => focus(node, { preventScroll: true }))
    return () => {
      if (command.input === search) command.input = null
    }
  }

  let own = $derived(
    withAttachment(
      mergeProps(
        {
          id,
          type: 'text',
          role: 'combobox',
          'aria-autocomplete': 'list',
          'aria-expanded': true,
          'aria-controls': command.listId,
          'aria-label': command.props.label || undefined,
          'aria-activedescendant': command.marked?.id,
          autocomplete: 'off',
          autocorrect: 'off',
          spellcheck: 'false',
          'data-command-input': '',
          // So that Enter right after a letter chooses from the new results.
          oninput: () => queueMicrotask(flushSync),
        },
        rest,
      ),
      key,
      attach,
    ),
  )
</script>

<Input bind:ref bind:value {...own} {child} />
