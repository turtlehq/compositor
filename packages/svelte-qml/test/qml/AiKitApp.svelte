<script>
  import {
    Trace,
    CodeBlock,
    Message,
    Bubble,
    MessageScroller,
    Button,
    Spinner,
  } from '../../src/ui/index.js'

  let traceOpen = $state(true)
  let lines = $state(['Alpha', 'Beta'])
</script>

<box class="flex flex-col gap-4 w-full h-full p-4" objectName="ai-kit-root">
  <text class="text-sm font-medium" objectName="ai-kit-title">AI primitives</text>

  <Trace.Root objectName="ai-trace" class="w-full max-w-md">
    <Trace.Collapsible bind:open={traceOpen}>
      <Trace.CollapsibleTrigger objectName="ai-trace-trigger">
        <Trace.Line status="running">
          <Trace.Icon><Spinner class="size-4" /></Trace.Icon>
          <Trace.Title><text>Thinking</text></Trace.Title>
        </Trace.Line>
      </Trace.CollapsibleTrigger>
      <Trace.CollapsibleContent class="px-2 pb-2">
        <text class="text-xs text-muted-foreground">Planning tool calls</text>
      </Trace.CollapsibleContent>
    </Trace.Collapsible>
    <Trace.Line status="error" objectName="ai-trace-error">
      <Trace.Icon><icon name="terminal" class="size-4" /></Trace.Icon>
      <Trace.Title><text>Failed to run test</text></Trace.Title>
    </Trace.Line>
  </Trace.Root>

  <CodeBlock.Root size="sm" class="w-full max-w-md" objectName="ai-code">
    <CodeBlock.Content code={'{"ok":true}'} lang="json" objectName="ai-code-content" />
  </CodeBlock.Root>

  <MessageScroller.Provider autoScroll>
    <MessageScroller.Root class="h-36 w-full max-w-md border border-border rounded-lg" objectName="ai-scroller">
      <MessageScroller.Viewport objectName="ai-scroller-viewport">
        <MessageScroller.Content>
          {#each lines as line, i (line)}
            <MessageScroller.Item messageId={`m-${i}`}>
              <Message.Root align={i % 2 === 0 ? 'end' : 'start'}>
                <Message.Content>
                  <Bubble.Root variant="muted">
                    <Bubble.Content><text>{line}</text></Bubble.Content>
                  </Bubble.Root>
                </Message.Content>
              </Message.Root>
            </MessageScroller.Item>
          {/each}
        </MessageScroller.Content>
      </MessageScroller.Viewport>
      <MessageScroller.Button objectName="ai-scroller-jump" />
    </MessageScroller.Root>
  </MessageScroller.Provider>

  <Button objectName="ai-add-line" size="sm" onclick={() => (lines = [...lines, `Line ${lines.length + 1}`])}>
    <text>Add line</text>
  </Button>
</box>