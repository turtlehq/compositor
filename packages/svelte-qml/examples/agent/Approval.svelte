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
  <box class="flex flex-col gap-4 rounded-2xl border border-border bg-popover px-5 py-4 mb-safe-offset-4 motion-safe:transition-opacity motion-safe:duration-200">
    <box class="flex flex-col gap-1">
      <text class="text-base font-semibold text-popover-foreground">{item.prompt}</text>
      {#if item.description}
        <text class="text-xs text-muted-foreground">{item.description}</text>
      {/if}
    </box>
    <box class={['flex gap-2.5', !approval && 'flex-col']}>
      {#each choices as choice (choice.value)}
        <Button
          objectName={choice.value}
          variant={choice.value === 'approve' ? 'default' : 'secondary'}
          class={['h-10 rounded-xl px-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.97]', approval && 'flex-1']}
          onclick={() => choose(choice.value)}>
          <text class={['text-sm font-medium', choice.value === 'approve' ? 'text-primary-foreground' : 'text-secondary-foreground']}>{choice.label}</text>
        </Button>
      {/each}
    </box>
    {#if item.input || !choices.length}
      <Input
        bind:value={typed}
        class="h-10 rounded-xl bg-card px-3 text-sm text-foreground placeholder-muted-foreground"
        placeholder={item.input?.placeholder ?? item.input?.label ?? 'Type an answer'}
        aria-label={item.prompt}
        onkeydown={(e) => e.key === 'Enter' && typed.trim() && choose(typed.trim())} />
    {/if}
    {#if !approval}
      <Button variant="ghost" class="h-9" onclick={() => onanswer(null)}>
        <text class="text-xs text-muted-foreground">Skip</text>
      </Button>
    {/if}
  </box>
{/if}
