<script>
  // Inline approval / questionnaire card for gated turtle-agent tool calls.
  // Uses individual @turtle/svelte-qml primitives (zero barrel imports).
  import Button from '@turtle/svelte-qml/ui/Button.svelte'
  import Input from '@turtle/svelte-qml/ui/Input.svelte'

  let { part, onanswer = () => {} } = $props()

  let given = $state({})
  let typed = $state('')

  const items = $derived(Array.isArray(part?.items) ? part.items : [])
  const item = $derived(items[Object.keys(given).length] ?? null)
  const rawChoices = $derived(Array.isArray(item?.choices) ? item.choices : [])
  const approval = $derived(
    rawChoices.some((c) => c.value === 'approve') && rawChoices.some((c) => c.value === 'deny')
  )
  // Place Deny on the left, Approve on the right; extra choices sit below.
  const choices = $derived(
    approval
      ? [...rawChoices]
          .filter((c) => c.value === 'deny' || c.value === 'approve')
          .sort((a, b) => (a.value === 'deny' ? -1 : b.value === 'deny' ? 1 : 0))
      : rawChoices
  )
  const extras = $derived(
    approval ? rawChoices.filter((c) => c.value !== 'deny' && c.value !== 'approve') : []
  )

  function choose(value) {
    if (!item) return
    const next = { ...given, [item.name]: value }
    typed = ''
    if (Object.keys(next).length === items.length) {
      onanswer(next)
      given = {}
    } else {
      given = next
    }
  }
</script>

{#if item}
  <box
    objectName="agent-approval-card"
    class="flex flex-col gap-2 rounded-lg border border-[var(--hl-border-subtle)] bg-[var(--hl-popover)] p-2.5 shrink-0">
    <box class="flex flex-col gap-0.5">
      <text class="text-[11px] font-semibold text-[var(--hl-fg)]">{item.prompt}</text>
      {#if item.description}
        <text class="text-[10px] text-[var(--hl-muted)]">{item.description}</text>
      {/if}
    </box>
    {#if choices.length > 0}
      <box class={`flex gap-1.5 ${approval ? 'flex-row' : 'flex-col'}`}>
        {#each choices as choice (choice.value)}
          <Button
            objectName={approval ? `agent-${choice.value}` : `agent-choice-${choice.value}`}
            variant={choice.value === 'approve' ? 'default' : 'secondary'}
            class={`h-7 px-2.5 rounded ${approval ? 'flex-1' : 'w-full justify-start'}`}
            onclick={() => choose(choice.value)}>
            <text
              class={`text-[11px] font-medium ${choice.value === 'approve' ? 'text-primary-foreground' : 'text-[var(--hl-fg)]'}`}>
              {choice.label}
            </text>
          </Button>
        {/each}
      </box>
    {/if}
    {#if extras.length > 0}
      <box class="flex flex-col gap-1">
        {#each extras as choice (choice.value)}
          <Button
            objectName={`agent-choice-${choice.value}`}
            variant="ghost"
            class="h-6 px-2 w-full justify-center rounded"
            onclick={() => choose(choice.value)}>
            <text class="text-[10px] font-medium text-[var(--hl-muted)]">{choice.label}</text>
          </Button>
        {/each}
      </box>
    {/if}
    {#if item.input || choices.length === 0}
      <Input
        bind:value={typed}
        objectName="agent-approval-input"
        class="h-7 rounded border border-[var(--hl-border-subtle)] bg-[var(--hl-layer3muted)] px-2 text-[11px] text-[var(--hl-fg)]"
        placeholder={item.input?.placeholder ?? item.input?.label ?? 'Type an answer'}
        aria-label={item.prompt}
        onkeydown={(e) => e.key === 'Enter' && typed.trim() && choose(typed.trim())} />
    {/if}
    {#if !approval}
      <Button variant="ghost" objectName="agent-approval-skip" class="h-6 px-2" onclick={() => onanswer(null)}>
        <text class="text-[10px] text-[var(--hl-muted)]">Skip</text>
      </Button>
    {/if}
  </box>
{/if}
