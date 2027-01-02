<script>
  import Part from '../Part.svelte'
  import Meta from './Meta.svelte'
  import { cn } from '../cn.js'
  import { normalizeStatus, resultTitle, statusForEnvelope, statusInfo } from './model.js'

  let {
    ref = $bindable(null),
    envelope = null,
    title = undefined,
    description = undefined,
    status = undefined,
    durationMs = undefined,
    steps = undefined,
    tokens = undefined,
    diffstat = undefined,
    error = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let env = $derived(envelope ?? null)
  let key = $derived(env ? statusForEnvelope(env) : normalizeStatus(status ?? 'pending'))
  let info = $derived(statusInfo(key))
  let heading = $derived(title ?? (env ? resultTitle(env) : 'Result'))
  let elapsed = $derived(durationMs !== undefined ? durationMs : env?.elapsedMs ?? null)
  let stepCount = $derived(steps !== undefined ? steps : env?.worker?.steps ?? null)
  let tokenData = $derived(tokens !== undefined ? tokens : env?.tokens ?? env?.worker?.tokens ?? null)
  let diff = $derived(diffstat !== undefined ? diffstat : env?.diffstat ?? null)
  let errorText = $derived(error ?? env?.error ?? '')
  let verify = $derived(env?.verify ?? [])
  let verifySummary = $derived.by(() => {
    if (!verify.length) return '';
    let passed = 0;
    let failed = 0;
    for (const item of verify) {
      if (item?.ok) passed += 1;
      else failed += 1;
    }
    if (!failed) return `${passed} ${passed === 1 ? 'check' : 'checks'} passed`;
    return `${passed} passed, ${failed} failed`;
  })
  let files = $derived.by(() => {
    const rows = [];
    const list = diff?.files ?? [];
    for (const file of list) {
      const additions = file.additions == null ? 0 : file.additions;
      const deletions = file.deletions == null ? 0 : file.deletions;
      rows.push({ path: file.path ?? '', stat: `+${additions} -${deletions}` });
    }
    if (!rows.length) {
      for (const path of env?.changedFiles ?? []) rows.push({ path: String(path), stat: '' });
    }
    return rows;
  })
  let shownFiles = $derived(files.slice(0, 8))
  let extraFiles = $derived(Math.max(0, files.length - 8))
</script>

<Part
  bind:ref
  data-slot="trace-result"
  data-status={key}
  base={cn('flex w-full min-w-0 flex-col gap-2 rounded-xl border px-3.5 py-3', info.border, info.surface)}
  class={className}
  {...rest}>
  <box class="flex w-full min-w-0 flex-row items-center gap-2">
    <icon name={info.icon} class={cn('size-4 shrink-0', info.mark)} />
    <text class="min-w-0 flex-1 text-sm font-semibold text-foreground">{heading}</text>
    {#if env?.nextBaton}
      <text class="shrink-0 text-xs text-muted-foreground">{env.nextBaton}</text>
    {/if}
  </box>
  {#if description}
    <text class="text-xs leading-relaxed text-muted-foreground">{description}</text>
  {/if}
  {#if env?.goal}
    <text class="text-xs leading-relaxed text-muted-foreground">{env.goal}</text>
  {/if}
  <Meta
    durationMs={elapsed}
    steps={stepCount}
    tokens={tokenData}
    diffstat={diff}
    detail>
    {#if verifySummary}
      <text class="whitespace-nowrap text-muted-foreground">{verifySummary}</text>
    {/if}
    {#if env?.reason && env.reason !== 'passed'}
      <text class="whitespace-nowrap font-mono text-muted-foreground">{env.reason}</text>
    {/if}
  </Meta>
  {#if shownFiles.length}
    <box class="flex w-full min-w-0 flex-col gap-1 rounded-lg border border-border bg-background/50 px-2.5 py-2">
      {#each shownFiles as file, index (`${file.path}-${index}`)}
        <box class="flex w-full min-w-0 flex-row items-center gap-2">
          <text class="min-w-0 flex-1 break-all font-mono text-xs text-foreground">{file.path}</text>
          {#if file.stat}
            <text class="shrink-0 text-xs tabular-nums text-muted-foreground">{file.stat}</text>
          {/if}
        </box>
      {/each}
      {#if extraFiles > 0}
        <text class="text-xs text-muted-foreground">and {extraFiles} more</text>
      {/if}
    </box>
  {/if}
  {#if errorText}
    <box class="flex w-full min-w-0 flex-row items-start gap-2">
      <icon name="alert-circle" class="mt-0.5 size-3.5 shrink-0 text-destructive" />
      <text class="min-w-0 flex-1 text-xs leading-relaxed text-foreground">{errorText}</text>
    </box>
  {/if}
  {@render children?.()}
</Part>
