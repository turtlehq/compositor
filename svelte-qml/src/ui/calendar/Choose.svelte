<script>
  // A month or a year from a list. Values are numbers, and Select's are text.
  import * as Select from '../select/index.js'

  let { items, selected = undefined, disabled = false, select, name } = $props()
  let options = $derived(items.map((item) => ({ value: String(item.value), label: item.label })))
</script>

<Select.Root type="single" value={String(selected?.value ?? '')} items={options} {disabled} onValueChange={(value) => value && select(Number(value))}>
  <Select.Trigger size="sm" class="w-auto px-2 gap-1" aria-label={name}><text>{selected?.label ?? ''}</text></Select.Trigger>
  <Select.Content>
    {#each options as option (option.value)}<Select.Item value={option.value} label={option.label} />{/each}
  </Select.Content>
</Select.Root>
