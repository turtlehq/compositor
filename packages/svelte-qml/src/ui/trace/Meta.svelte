<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'
  import { formatDiffstat, formatDuration, formatSteps, formatTokens } from './model.js'

  let {
    ref = $bindable(null),
    durationMs = null,
    steps = null,
    tokens = null,
    diffstat = null,
    detail = false,
    items = [],
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let parts = $derived.by(() => {
    const list = [];
    const duration = formatDuration(durationMs);
    if (duration) list.push(duration);
    const stepText = formatSteps(steps);
    if (stepText) list.push(stepText);
    const tokenText = formatTokens(tokens, { detail });
    if (tokenText) list.push(tokenText);
    const diff = formatDiffstat(diffstat);
    if (diff) list.push(diff);
    for (const item of items ?? []) {
      if (item != null && item !== '') list.push(String(item));
    }
    return list;
  })
</script>

<Part
  bind:ref
  data-slot="trace-meta"
  base="flex flex-row flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground"
  class={className}
  {...rest}>
  {#each parts as part (part)}
    <text class="tabular-nums whitespace-nowrap text-muted-foreground">{part}</text>
  {/each}
  {@render children?.()}
</Part>
