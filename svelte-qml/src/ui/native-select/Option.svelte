<script>
  import { nativeOptGroupContext, nativeSelectContext } from './context.js'

  let { value, label = undefined, disabled = false } = $props()

  const select = nativeSelectContext.get()
  const group = nativeOptGroupContext.find()

  // svelte-ignore state_referenced_locally
  const remove = select.register({
    value: String(value),
    label: label ?? String(value),
    disabled: Boolean(disabled || group?.disabled),
    group: group?.label ?? '',
  })
  $effect(() => () => remove())
</script>

