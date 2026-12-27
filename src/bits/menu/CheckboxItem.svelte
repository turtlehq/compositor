<script>
  import BaseItem from './BaseItem.svelte'
  import { checkboxGroupContext, menuContext } from './menu.svelte.js'

  let {
    ref = $bindable(null),
    checked = $bindable(false),
    indeterminate = $bindable(false),
    value = undefined,
    onCheckedChange = undefined,
    onIndeterminateChange = undefined,
    ...rest
  } = $props()

  const menu = menuContext.get()
  const group = checkboxGroupContext.find()
  let isChecked = $derived(group ? group.has(value) : checked)

  // In a group, `bind:checked` follows the group's value.
  $effect(() => {
    if (group) checked = isChecked
  })

  function choose() {
    const next = indeterminate || !isChecked
    if (indeterminate) {
      indeterminate = false
      onIndeterminateChange?.(false)
    }
    group?.set(value, next)
    checked = next
    onCheckedChange?.(next)
  }
</script>

<BaseItem
  bind:ref
  {menu}
  kind="checkbox-item"
  own={{
    role: 'menuitemcheckbox',
    'aria-checked': indeterminate ? 'mixed' : isChecked,
    'data-state': indeterminate ? 'indeterminate' : isChecked ? 'checked' : 'unchecked',
  }}
  told={{ checked: isChecked, indeterminate }}
  {choose}
  {...rest} />
