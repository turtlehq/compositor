<script>
  import { copyText, getLaunchArgs } from '#platform'
  import { Button, Sidebar, Message, Bubble, MessageScroller } from '../../src/ui/index.js'
  import { Chat } from './chat.svelte.js'
  import { scriptedTransport } from './scripted.js'
  import { serverTransport } from './server.js'
  import { OPENING, story } from './story.js'
  import Approval from './Approval.svelte'
  import ChatSidebar from './ChatSidebar.svelte'
  import PromptInput from './PromptInput.svelte'
  import ReplyBody from './ReplyBody.svelte'
  import Thought from './Thought.svelte'
  import Tools from './Tools.svelte'

  // `--pair CODE` talks to a turtle-agent server; without it the demo plays.
  const args = getLaunchArgs()
  const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback)
  const pair = option('--pair', '')
  const chat = new Chat(
    pair
      ? serverTransport({ url: `http://127.0.0.1:${option('--port', '4318')}`, code: pair })
      : scriptedTransport(story)
  )
  const suggestions = pair ? ['What are you able to do?', 'What was I working on last?'] : [OPENING]
  $effect(() => chat.start())

  let draft = $state('')
  let sidebarOpen = $state(true)
  let visibleCount = $state(12)
  let copiedId = $state('')

  const hour = new Date().getHours()
  const greetingText =
    hour >= 5 && hour < 12
      ? 'Morning chat?'
      : hour >= 12 && hour < 17
        ? 'Afternoon chat?'
        : hour >= 17 && hour < 21
          ? 'Evening chat?'
          : 'Moonlit chat?'
  const greetingIcon = hour >= 5 && hour < 21 ? 'sun' : 'moon'

  $effect(() => {
    void chat.activeId
    visibleCount = 12
  })

  function send() {
    if (chat.send(draft)) draft = ''
  }

  function copyReply(id, parts) {
    const text = parts
      .filter((p) => p.type === 'text' && p.text)
      .map((p) => p.text)
      .join('\n\n')
    if (!text) return
    copyText(text)
    copiedId = id
    setTimeout(() => {
      if (copiedId === id) copiedId = ''
    }, 1400)
  }

  function onGlobalKeyDown(e) {
    if (!(e.ctrlKey || e.metaKey)) return
    const key = String(e.key || '').toLowerCase()
    if (key === 'b') {
      e.preventDefault?.()
      sidebarOpen = !sidebarOpen
    } else if (key === 'n') {
      e.preventDefault?.()
      chat.create()
    }
  }

  // A tool's answer arrives in a message of its own, or in the same one.
  let results = $derived.by(() => {
    const found = {}
    for (const message of chat.messages)
      for (const part of message.parts) if (part.type === 'tool-result') found[part.id] = part
    return found
  })

  // Only what follows the last question can still be running. Anything older
  // that has no end was stopped.
  let asked = $derived(chat.messages.reduce((at, message, i) => (message.role === 'user' ? i : at), -1))
  let visibleOffset = $derived(Math.max(0, chat.messages.length - visibleCount))
  let visibleMessages = $derived(chat.messages.slice(visibleOffset))
  let activeTitle = $derived(chat.chats.find((c) => c.id === chat.activeId)?.title || 'New chat')
  let recentChats = $derived(chat.chats.filter((c) => c.id !== chat.activeId && c.title && c.title !== 'New chat').slice(0, 3))

  function brief(part) {
    if (!part) return null
    if (part.error) return part.error
    if (typeof part.result === 'string') return part.result.split('\n')[0].slice(0, 80)
    return 'Done'
  }

  // Runs of tool calls draw as one block; results join their call.
  function blocks(parts, running) {
    const out = []
    for (const [i, part] of parts.entries()) {
      if (part.type === 'tool-call') {
        const call = { id: part.id, toolName: part.toolName.replace(/_/g, ' '), result: brief(results[part.id]) ?? (running ? null : 'Stopped') }
        const last = out[out.length - 1]
        if (last?.type === 'tools') last.calls.push(call)
        else out.push({ key: i, type: 'tools', calls: [call] })
      } else if ((part.type === 'text' || part.type === 'reasoning') && part.text.trim()) {
        out.push({ key: i, type: part.type, part, live: running && i === parts.length - 1 })
      }
    }
    return out
  }

  const hints = { ready: 'Ask or tell me something', connecting: 'Connecting…', error: 'Try again' }
  let canSend = $derived(chat.status === 'ready' || (chat.status === 'error' && chat.messages.length > 0))
</script>

<Sidebar.Provider bind:open={sidebarOpen} mobileBelow={600} width={248} onkeydown={onGlobalKeyDown}>
  <ChatSidebar {chat} />

  <Sidebar.Inset class="bg-background px-safe">
    <box class="flex items-center justify-between gap-2 px-3 pt-safe pb-2 border-b border-border/60">
      <Sidebar.Trigger objectName="sidebar-trigger" />
      <text objectName="chat-title" class="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{activeTitle}</text>
      {#if !sidebarOpen}
        <Button
          variant="ghost"
          size="icon-sm"
          objectName="header-new-chat"
          aria-label="New chat"
          class="motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.95]"
          onclick={() => chat.create()}>
          <icon name="plus" class="size-4" />
        </Button>
      {/if}
    </box>

    {#if chat.messages.length === 0}
      <box class="flex min-h-0 flex-1 flex-col items-center justify-center px-5 pb-safe-offset-5">
        <box class="flex w-full max-w-[600px] flex-col gap-5">
          <box class="flex flex-col items-center gap-2.5 pb-1">
            <icon name={greetingIcon} class="size-7 text-muted-foreground" />
            <text objectName="landing-greeting" class="text-2xl leading-tight font-semibold text-foreground">{greetingText}</text>
          </box>

          <PromptInput
            bind:value={draft}
            placeholder={hints[chat.status] ?? 'On it…'}
            busy={chat.busy}
            {canSend}
            onsend={send}
            oncancel={() => chat.cancel()} />

          <box class="flex flex-col gap-2">
            {#each suggestions as suggestion, i}
              <Button
                variant="secondary"
                objectName={i === 0 ? 'opening' : `suggestion-${i}`}
                class="h-auto w-full justify-between gap-3 rounded-xl border border-border/60 px-4 py-3 text-left motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-[0.98]"
                onclick={() => chat.send(suggestion)}>
                <text class="min-w-0 flex-1 text-sm font-normal text-secondary-foreground">{suggestion}</text>
                <icon name="arrow-right" class="size-4 shrink-0 text-muted-foreground" />
              </Button>
            {/each}
          </box>

          {#if recentChats.length > 0}
            <box class="flex flex-col gap-2 pt-2">
              <box class="flex items-center justify-between">
                <text class="text-xs font-medium text-muted-foreground">Recent chats</text>
                <Button variant="ghost" size="sm" class="h-6 px-1.5" onclick={() => (sidebarOpen = true)}>
                  <text class="text-xs text-muted-foreground">View all</text>
                </Button>
              </box>
              <box class="flex flex-col gap-1.5">
                {#each recentChats as item (item.id)}
                  <Button
                    variant="ghost"
                    class="h-auto w-full justify-start gap-2.5 rounded-xl border border-border/50 bg-card/60 px-3 py-2.5 text-left"
                    onclick={() => chat.open(item.id)}>
                    <icon name="message-square" class="size-3.5 shrink-0 text-muted-foreground" />
                    <text class="min-w-0 flex-1 truncate text-xs text-foreground">{item.title}</text>
                  </Button>
                {/each}
              </box>
            </box>
          {/if}
        </box>
      </box>
    {:else}
      {#key chat.activeId}
        <MessageScroller.Provider autoScroll>
          <MessageScroller.Root class="min-h-0 flex-1" objectName="chat-scroller">
            <MessageScroller.Viewport class="items-center px-4 pt-5 pb-6 select-text" objectName="chat-viewport">
              <MessageScroller.Content class="w-full max-w-[720px] mx-auto gap-5">
                {#if visibleOffset > 0}
                  <MessageScroller.Item messageId="load-older">
                    <Button
                      variant="ghost"
                      size="sm"
                      objectName="load-older"
                      class="self-center"
                      onclick={() => (visibleCount += 16)}>
                      <text class="text-xs text-muted-foreground">{`Show earlier messages (${visibleOffset} more)`}</text>
                    </Button>
                  </MessageScroller.Item>
                {/if}
                {#each visibleMessages as message, j (message.id)}
                  {@const i = visibleOffset + j}
                  <MessageScroller.Item messageId={message.id}>
                    {#if message.role === 'user'}
                      <Message.Root align="end" objectName="user-message">
                        <Message.Content>
                          <Bubble.Root variant="muted" align="end" class="w-full max-w-none rounded-xl px-4 py-3">
                            <Bubble.Content>
                              <text class="w-full text-sm leading-relaxed text-foreground">{message.parts[0].text}</text>
                            </Bubble.Content>
                          </Bubble.Root>
                        </Message.Content>
                      </Message.Root>
                    {:else if message.role === 'assistant'}
                      <Message.Root align="start" objectName="assistant-message">
                        <Message.Content>
                          {#each blocks(message.parts, chat.busy && i > asked) as block (block.key)}
                            {#if block.type === 'tools'}
                              <Tools calls={block.calls} />
                            {:else if block.type === 'reasoning'}
                              <Thought text={block.part.text} live={block.live && chat.status === 'streaming'} />
                            {:else}
                              <ReplyBody text={block.part.text} />
                            {/if}
                          {/each}
                          {#if !(chat.busy && i > asked) && message.parts.some((p) => p.type === 'text' && p.text?.trim())}
                            <box class="flex items-center gap-1 pt-0.5 select-none">
                              <Button
                                variant="ghost"
                                size="sm"
                                class="h-7 gap-1.5 px-2 text-muted-foreground"
                                aria-label="Copy reply"
                                onclick={() => copyReply(message.id, message.parts)}>
                                <icon name={copiedId === message.id ? 'check' : 'copy'} class="size-3.5 text-muted-foreground" />
                                <text class="text-xs text-muted-foreground">{copiedId === message.id ? 'Copied' : 'Copy'}</text>
                              </Button>
                            </box>
                          {/if}
                        </Message.Content>
                      </Message.Root>
                    {/if}
                  </MessageScroller.Item>
                {/each}
              </MessageScroller.Content>
            </MessageScroller.Viewport>
            <MessageScroller.Button objectName="chat-scroll-jump" class="right-4 bottom-24" />
          </MessageScroller.Root>
        </MessageScroller.Provider>
      {/key}

      {#if chat.error}
        <box class="flex w-full justify-center px-4">
          <text class="w-full max-w-[720px] py-1.5 text-xs text-destructive">{chat.error}</text>
        </box>
      {/if}
      {#if chat.question}
        {#key chat.question.id}
          <box class="flex w-full justify-center px-4">
            <box class="w-full max-w-[720px]">
              <Approval part={chat.question} onanswer={(answers) => chat.answer(chat.question.id, answers)} />
            </box>
          </box>
        {/key}
      {:else}
        <box class="flex w-full justify-center px-4 pt-2 pb-safe-offset-5">
          <box class="w-full max-w-[720px]">
            <PromptInput
              bind:value={draft}
              placeholder={hints[chat.status] ?? 'On it…'}
              busy={chat.busy}
              {canSend}
              onsend={send}
              oncancel={() => chat.cancel()} />
          </box>
        </box>
      {/if}
    {/if}
  </Sidebar.Inset>
</Sidebar.Provider>
