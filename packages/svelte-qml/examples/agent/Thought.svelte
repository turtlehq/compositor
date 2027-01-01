<script>
  import { Trace } from '../../src/ui/index.js'
  import { plain, tail } from './plain.js'

  let { text, live } = $props()
  let opened = $state(null)
  let open = $derived(opened ?? live)
  let body = $derived(live && opened == null ? tail(plain(text), 220) : plain(text))
</script>

<Trace.Root class="w-full">
  <Trace.Collapsible {open} onOpenChange={(next) => (opened = next)}>
    <Trace.CollapsibleTrigger objectName="thought-trigger">
      <Trace.Line status={live ? 'running' : undefined}>
        <Trace.Icon>
          <icon name={open ? 'chevron-down' : 'chevron-right'} class="size-3.5 text-muted-foreground" />
        </Trace.Icon>
        <Trace.Title>
          <text class="text-xs font-normal text-muted-foreground">{live ? 'Thinking' : 'Thought it through'}</text>
        </Trace.Title>
      </Trace.Line>
    </Trace.CollapsibleTrigger>
    <Trace.CollapsibleContent class="px-2 pb-2">
      <text class="text-xs leading-relaxed text-muted-foreground">{body}</text>
    </Trace.CollapsibleContent>
  </Trace.Collapsible>
</Trace.Root>