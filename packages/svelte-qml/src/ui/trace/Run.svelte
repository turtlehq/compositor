<script>
  import Part from '../Part.svelte'
  import TurtleLoader from '../TurtleLoader.svelte'
  import { cn } from '../cn.js'
  import { normalizeStatus, statusInfo, statusLabel } from './model.js'
  import Meta from './Meta.svelte'
  import CollapsibleRoot from './Collapsible.svelte'
  import CollapsibleTrigger from './CollapsibleTrigger.svelte'
  import CollapsibleContent from './CollapsibleContent.svelte'

  let {
    ref = $bindable(null),
    title = 'Run',
    subtitle = '',
    status = 'pending',
    durationMs = null,
    steps = null,
    tokens = null,
    diffstat = null,
    collapsible = false,
    open = $bindable(true),
    showStatus = true,
    showMeta = true,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let key = $derived(normalizeStatus(status))
  let info = $derived(statusInfo(key))
  let running = $derived(key === 'running')
  let hasMeta = $derived(
    Boolean(
      showMeta &&
        (durationMs != null || steps != null || tokens != null || diffstat != null),
    ),
  )
</script>

{#snippet header()}
  <box class="flex w-full min-w-0 flex-row items-center gap-2">
    {#if collapsible}
      <icon
        name="chevron-down"
        class={cn('size-3.5 shrink-0 text-muted-foreground', open && 'rotate-180')} />
    {/if}
    {#if running}
      <TurtleLoader class="size-4 shrink-0" label={`${title} running`} />
    {:else}
      <icon name={info.icon} class={cn('size-4 shrink-0', info.mark)} />
    {/if}
    <box class="flex min-w-0 flex-1 flex-col gap-0.5">
      <text class="min-w-0 truncate text-sm font-medium text-foreground">{title}</text>
      {#if subtitle}
        <text class="min-w-0 truncate text-xs text-muted-foreground">{subtitle}</text>
      {/if}
      {#if hasMeta}
        <Meta class="pt-0.5" {durationMs} {steps} {tokens} {diffstat} />
      {/if}
    </box>
    {#if showStatus}
      <text class="shrink-0 text-xs text-muted-foreground">{statusLabel(key)}</text>
    {/if}
  </box>
{/snippet}

{#snippet body()}
  {#if children}
    <box class="flex w-full min-w-0 flex-col gap-2">
      {@render children()}
    </box>
  {/if}
{/snippet}

<Part
  bind:ref
  data-slot="trace-run"
  data-status={key}
  base={cn(
    'flex w-full min-w-0 flex-col gap-2 rounded-xl border bg-card px-3 py-2.5',
    info.border,
  )}
  class={className}
  {...rest}>
  {#if collapsible}
    <CollapsibleRoot bind:open class="w-full">
      <CollapsibleTrigger class="w-full">
        {@render header()}
      </CollapsibleTrigger>
      <CollapsibleContent class="w-full">
        <box class="flex w-full min-w-0 flex-col gap-2 pt-2">
          {@render body()}
        </box>
      </CollapsibleContent>
    </CollapsibleRoot>
  {:else}
    {@render header()}
    {@render body()}
  {/if}
</Part>
