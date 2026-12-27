<script>
  import { Button, Input } from '../../src/ui/index.js'

  // One question at a time. Approvals are a question with approve and deny.
  let { part, onanswer } = $props()

  let given = $state({})
  let typed = $state('')
  let item = $derived(part.items[Object.keys(given).length])
  let approval = $derived(item?.choices?.length === 2 && item.choices.some((c) => c.value === 'deny'))
  // Declining sits on the left, where a thumb is less likely to land.
  let choices = $derived(approval ? [...item.choices].reverse() : (item?.choices ?? []))

  function choose(value) {
    const next = { ...given, [item.name]: value }
    typed = ''
    if (Object.keys(next).length === part.items.length) onanswer(next)
    else given = next
  }
</script>

{#if item}
  <box class="flex flex-col gap-4 rounded-t-3xl bg-[#171a16] px-5 pt-5 pb-safe-offset-6">
    <box class="flex flex-col gap-1">
      <text class="text-xl font-semibold text-[#f4f5ef]">{item.prompt}</text>
      {#if item.description}
        <text class="text-sm text-[#a9b0a2]">{item.description}</text>
      {/if}
    </box>
    <box class={['flex gap-3', !approval && 'flex-col']}>
      {#each choices as choice (choice.value)}
        <Button
          objectName={choice.value}
          variant={choice.value === 'approve' ? 'default' : 'secondary'}
          class={[
            'h-14 rounded-2xl px-4',
            approval && 'flex-1',
            choice.value === 'approve'
              ? 'bg-[#ff6a3d] hover:bg-[#ff8159] text-[#171a16]'
              : 'bg-[#2c312a] hover:bg-[#3a4037] text-[#f4f5ef]',
          ]}
          onclick={() => choose(choice.value)}>
          <text class={['text-base font-medium', choice.value === 'approve' ? 'text-[#171a16]' : 'text-[#f4f5ef]']}>{choice.label}</text>
        </Button>
      {/each}
    </box>
    {#if item.input || !choices.length}
      <Input
        bind:value={typed}
        class="h-12 rounded-2xl border-0 bg-[#f4f5ef] px-4 text-base text-[#171a16] placeholder-[#5b6357]"
        placeholder={item.input?.placeholder ?? item.input?.label ?? 'Type an answer'}
        aria-label={item.prompt}
        onkeydown={(e) => e.key === 'Enter' && typed.trim() && choose(typed.trim())} />
    {/if}
    {#if !approval}
      <Button variant="ghost" class="h-11 hover:bg-[#2c312a]" onclick={() => onanswer(null)}>
        <text class="text-sm text-[#a9b0a2]">Skip</text>
      </Button>
    {/if}
  </box>
{/if}
