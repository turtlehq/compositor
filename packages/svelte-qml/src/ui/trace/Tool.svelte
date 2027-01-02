<script>
  import Part from '../Part.svelte'
  import TurtleLoader from '../TurtleLoader.svelte'
  import { cn } from '../cn.js'
  import { normalizeStatus, statusInfo } from './model.js'
  import Output from './Output.svelte'
  import CollapsibleRoot from './Collapsible.svelte'
  import CollapsibleTrigger from './CollapsibleTrigger.svelte'
  import CollapsibleContent from './CollapsibleContent.svelte'

  let {
    ref = $bindable(null),
    name = 'tool',
    summary = '',
    status = 'pending',
    icon = 'terminal',
    input = '',
    output = '',
    open = $bindable(false),
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let key = $derived(normalizeStatus(status))
  let info = $derived(statusInfo(key))
  let running = $derived(key === 'running')
  let hasDetails = $derived(Boolean(input || output))
</script>

{#snippet head()}
  <box class="flex w-full min-w-0 flex-row items-center gap-2 px-2 py-1.5">
    <icon name={icon} class="size-4 shrink-0 text-muted-foreground" />
    <text class="shrink-0 font-mono text-xs text-foreground">{name}</text>
    {#if summary}
      <text class="min-w-0 flex-1 truncate text-xs text-muted-foreground">{summary}</text>
    {:else}
      <box class="min-w-0 flex-1"></box>
    {/if}
    {#if running}
      <TurtleLoader class="size-3.5 shrink-0" label={`${name} running`} />
    {:else}
      <icon name={info.icon} class={cn('size-3.5 shrink-0', info.mark)} />
    {/if}
    {#if hasDetails}
      <icon
        name="chevron-down"
        class={cn('size-3.5 shrink-0 text-muted-foreground', open && 'rotate-180')} />
    {/if}
  </box>
{/snippet}

{#snippet body()}
  <box class="flex w-full min-w-0 flex-col gap-2 px-2.5 pb-2.5">
    {#if input}
      <Output text={input} title="input" lang="text" streaming={running} />
    {/if}
    {#if output}
      <Output
        text={output}
        title="output"
        stream={key === 'error' || key === 'rejected' ? 'stderr' : 'stdout'}
        streaming={running} />
    {/if}
    {@render children?.()}
  </box>
{/snippet}

<Part
  bind:ref
  data-slot="trace-tool"
  data-status={key}
  base="flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card"
  class={className}
  {...rest}>
  {#if hasDetails}
    <CollapsibleRoot bind:open class="w-full">
      <CollapsibleTrigger class="w-full rounded-none">
        {@render head()}
      </CollapsibleTrigger>
      <CollapsibleContent class="w-full">
        {@render body()}
      </CollapsibleContent>
    </CollapsibleRoot>
  {:else}
    {@render head()}
    {#if children}
      <box class="flex w-full min-w-0 flex-col gap-2 px-2.5 pb-2.5">
        {@render children?.()}
      </box>
    {/if}
  {/if}
</Part>
