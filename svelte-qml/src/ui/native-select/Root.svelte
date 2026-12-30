<script>
  import * as Select from '../select/index.js'
  import { nativeSelectContext } from './context.js'

  let {
    ref = $bindable(null),
    value = $bindable(''),
    placeholder = 'Select…',
    disabled = false,
    size = 'default',
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let options = $state([])
  let nextId = 1

  nativeSelectContext.set({
    register(entry) {
      const id = nextId++
      options = [...options, { id, ...entry }]
      return () => {
        options = options.filter((o) => o.id !== id)
      }
    },
  })

  let items = $derived(options.map((o) => ({ value: o.value, label: o.label, disabled: o.disabled })))
  let ungrouped = $derived(options.filter((o) => !o.group))
  let groupNames = $derived([...new Set(options.filter((o) => o.group).map((o) => o.group))])
</script>

<!-- Keeps declarative Option/OptGroup children mounted in both Qt and Chromium. -->
<box class="w-0 h-0 overflow-hidden" aria-hidden={true}>
  {@render children?.()}
</box>

<Select.Root type="single" bind:value {items} {disabled}>
  <Select.Trigger bind:ref {size} {...rest} class={className}>
    <Select.Value {placeholder} />
  </Select.Trigger>
  <Select.Content>
    {#each ungrouped as opt (opt.id)}
      <Select.Item value={opt.value} label={opt.label} disabled={opt.disabled}>
        <text>{opt.label}</text>
      </Select.Item>
    {/each}
    {#each groupNames as name (name)}
      <Select.Group>
        <Select.GroupHeading><text>{name}</text></Select.GroupHeading>
        {#each options.filter((o) => o.group === name) as opt (opt.id)}
          <Select.Item value={opt.value} label={opt.label} disabled={opt.disabled}>
            <text>{opt.label}</text>
          </Select.Item>
        {/each}
      </Select.Group>
    {/each}
  </Select.Content>
</Select.Root>

