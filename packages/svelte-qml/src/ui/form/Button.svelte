<script>
  import Button from '../Button.svelte'
  import { formContext } from './context.js'

  let { ref = $bindable(null), form = undefined, onclick = undefined, ...rest } = $props()
  const parentForm = formContext.find()
</script>

<Button
  bind:ref
  type="button"
  {...rest}
  onclick={(ev) => {
    onclick?.(ev)
    if (!ev?.defaultPrevented) (form ?? parentForm)?.submit()
  }} />

