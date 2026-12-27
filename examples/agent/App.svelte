<script>
  import { setTheme } from '#platform'
  import { Markdown } from '../../src/markdown/index.js'
  import { Button, Input, Sidebar } from '../../src/ui/index.js'
  import { Chat } from './chat.svelte.js'
  import { scriptedTransport } from './scripted.js'
  import { serverTransport } from './server.js'
  import { OPENING, story } from './story.js'
  import { followEnd } from './follow.js'
  import Approval from './Approval.svelte'
  import ChatSidebar from './ChatSidebar.svelte'
  import Thought from './Thought.svelte'
  import Tools from './Tools.svelte'

  // The app has colors of its own, whatever the system's are.
  setTheme({
    system: false,
    scheme: 'light',
    colors: {
      background: '#eceee6',
      foreground: '#171a16',
      card: '#f4f5ef',
      'card-foreground': '#171a16',
      popover: '#f4f5ef',
      'popover-foreground': '#171a16',
      muted: '#dcdfd5',
      'muted-foreground': '#5b6357',
      secondary: '#dcdfd5',
      'secondary-foreground': '#171a16',
      accent: '#d0d4c8',
      'accent-foreground': '#171a16',
      border: '#b9beaf',
      input: '#b9beaf',
      ring: '#171a16',
      destructive: '#a3361a',
      'destructive-foreground': '#f4f5ef',
      primary: '#171a16',
      'primary-foreground': '#f4f5ef',
      sidebar: '#e4e7dd',
      'sidebar-foreground': '#171a16',
      'sidebar-accent': '#d5d9cc',
      'sidebar-accent-foreground': '#171a16',
      'sidebar-border': '#c2c7b8',
      blue: '#1f5fae',
    }
  })

  // `--pair CODE` talks to a turtle-agent server; without it the demo plays.
  const args = typeof Qt === 'undefined' ? [] : [...Qt.application.arguments]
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

  $effect(() => {
    void chat.activeId
    visibleCount = 12
  })

  function send() {
    if (chat.send(draft)) draft = ''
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

<Sidebar.Provider bind:open={sidebarOpen} mobileBelow={600} width={248}>
  <ChatSidebar {chat} />

  <Sidebar.Inset class="bg-[#eceee6] px-safe">
    <box class="flex items-center justify-between gap-2 px-3 pt-safe pb-2 border-b border-border/60">
      <Sidebar.Trigger objectName="sidebar-trigger" />
      <text objectName="chat-title" class="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{activeTitle}</text>
      <Button
        variant="ghost"
        size="icon-sm"
        objectName="header-new-chat"
        aria-label="New chat"
        onclick={() => chat.create()}>
        <icon name="plus" class="size-4" />
      </Button>
    </box>

    {#if chat.messages.length === 0}
      <box class="flex min-h-0 flex-1 flex-col justify-end gap-5 px-5 pb-5">
        <text class="text-3xl leading-tight font-semibold text-[#171a16]">What’s going on?</text>
        {#each suggestions as suggestion, i}
          <Button
            variant="secondary"
            objectName={i === 0 ? 'opening' : `suggestion-${i}`}
            class="h-auto w-full justify-between gap-3 rounded-2xl p-4 text-left"
            onclick={() => chat.send(suggestion)}>
            <text class="min-w-0 flex-1 text-base font-normal text-[#171a16]">{suggestion}</text>
            <icon name="arrow-right" class="size-5 shrink-0 text-[#171a16]" />
          </Button>
        {/each}
      </box>
    {:else}
      {#key chat.activeId}
        <scroll {@attach followEnd} class="flex min-h-0 flex-1 flex-col gap-5 px-5 pt-6 pb-6 select-text">
          {#if visibleOffset > 0}
            <Button
              variant="ghost"
              size="sm"
              objectName="load-older"
              class="self-center"
              onclick={() => (visibleCount += 16)}>
              <text class="text-xs text-muted-foreground">{`Show earlier messages (${visibleOffset} more)`}</text>
            </Button>
          {/if}
          {#each visibleMessages as message, j (message.id)}
            {@const i = visibleOffset + j}
            {#if message.role === 'user'}
              <box class="flex shrink-0 justify-end">
                <box class="flex max-w-[270px] rounded-2xl rounded-br-md bg-[#171a16] px-4 py-3">
                  <text class="text-base text-[#f4f5ef]">{message.parts[0].text}</text>
                </box>
              </box>
            {:else if message.role === 'assistant'}
              <box class="flex shrink-0 flex-col gap-4">
                {#each blocks(message.parts, chat.busy && i > asked) as block (block.key)}
                  {#if block.type === 'tools'}
                    <Tools calls={block.calls} />
                  {:else if block.type === 'reasoning'}
                    <Thought text={block.part.text} live={block.live && chat.status === 'streaming'} />
                  {:else}
                    <Markdown text={block.part.text} breaks class="text-lg leading-normal text-foreground" />
                  {/if}
                {/each}
              </box>
            {/if}
          {/each}
        </scroll>
      {/key}
    {/if}

    {#if chat.error}
      <text class="px-5 py-2 text-sm text-[#a3361a]">{chat.error}</text>
    {/if}
    {#if chat.question}
      {#key chat.question.id}
        <Approval part={chat.question} onanswer={(answers) => chat.answer(chat.question.id, answers)} />
      {/key}
    {:else}
      <box class="flex items-center gap-2 px-4 pt-2 pb-safe-offset-5">
        <Input
          bind:value={draft}
          class="h-12 flex-1 rounded-2xl border-0 bg-[#ffffff] px-4 text-base text-[#171a16] placeholder-[#5b6357]"
          placeholder={hints[chat.status] ?? 'On it…'}
          aria-label="Message"
          onkeydown={(e) => e.key === 'Enter' && send()} />
        <Button
          objectName="send"
          size="icon"
          class="size-12 rounded-2xl bg-[#171a16] disabled:opacity-30"
          aria-label={chat.busy ? 'Stop' : 'Send'}
          disabled={!chat.busy && (!draft.trim() || !canSend)}
          onclick={() => (chat.busy ? chat.cancel() : send())}>
          <icon name={chat.busy ? 'square' : 'arrow-up'} class="size-5 text-[#f4f5ef]" />
        </Button>
      </box>
    {/if}
  </Sidebar.Inset>
</Sidebar.Provider>
