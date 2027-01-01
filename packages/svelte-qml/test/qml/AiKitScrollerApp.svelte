<script>
  import { MessageScroller, Message, Bubble } from '../../src/ui/index.js'

  let lines = $state(['One', 'Two'])
</script>

<box class="flex flex-col w-full h-full p-4" objectName="ai-scroll-root">
  <MessageScroller.Provider autoScroll>
    <MessageScroller.Root class="h-40 w-full border border-border rounded-lg" objectName="ai-scroller">
      <MessageScroller.Viewport objectName="ai-scroller-viewport">
        <MessageScroller.Content>
          {#each lines as line, i (line)}
            <MessageScroller.Item messageId={`m-${i}`}>
              <Message.Root>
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
</box>