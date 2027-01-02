<script>
  // In-shell turtle-agent sidebar pane (Qt + Web parity).
  // Supports live HTTP + SSE streaming, kit transcript (MessageScroller / ReplyBody / Tools),
  // inline approval cards, and offline StageCommands slash commands.
  import { untrack } from 'svelte'
  import SidebarHeader from '@turtle/svelte-qml/ui/sidebar/Header.svelte'
  import SidebarContent from '@turtle/svelte-qml/ui/sidebar/Content.svelte'
  import Button from '@turtle/svelte-qml/ui/Button.svelte'
  import Input from '@turtle/svelte-qml/ui/Input.svelte'
  import * as Message from '@turtle/svelte-qml/ui/message/index.js'
  import * as Bubble from '@turtle/svelte-qml/ui/bubble/index.js'
  import * as MessageScroller from '@turtle/svelte-qml/ui/message-scroller/index.js'
  import { AGENT_LENS } from '../model/lenses.js'
  import { createAgentSession } from '../model/agent-client.svelte.js'
  import AgentApprovalCard from './AgentApprovalCard.svelte'
  import AgentPromptComposer from './agent/AgentPromptComposer.svelte'
  import ReplyBody from '../../../../packages/svelte-qml/examples/agent/ReplyBody.svelte'
  import Thought from '../../../../packages/svelte-qml/examples/agent/Thought.svelte'
  import Tools from '../../../../packages/svelte-qml/examples/agent/Tools.svelte'

  let {
    width,
    stageBus = null,
    stageLens = 'workbench',
    onExpand = () => {}
  } = $props()

  const session = createAgentSession({ stageBus: untrack(() => stageBus) })
  $effect(() => () => session.dispose())

  let draft = $state('')
  let showConnect = $state(false)
  let urlInput = $state(session.url)
  let pairInput = $state('')

  $effect(() => {
    if (!showConnect && session.url) urlInput = session.url
  })

  const hints = {
    ready: 'Ask turtle-agent, @mention, or /desk…',
    connecting: 'Connecting…',
    error: 'Try again',
    streaming: 'On it…',
    'awaiting-input': 'Answer the approval prompt',
  }

  const statusLabel = $derived(
    session.status === 'ready'
      ? (session.provider === 'ollama' ? session.model : 'Live')
      : session.status === 'streaming'
        ? 'Typing'
        : session.status === 'awaiting-input'
          ? 'Approval'
          : session.status === 'connecting'
            ? 'Connecting'
            : session.status === 'error'
              ? 'Error'
              : 'Local'
  )

  const canSend = $derived(
    session.status === 'ready' ||
      session.status === 'disconnected' ||
      (session.status === 'error' && session.messages.length > 0)
  )

  const composerPlaceholder = $derived(
    session.connected
      ? (hints[session.status] ?? hints.ready)
      : 'Try @Horizon, /desk coding, /help'
  )

  const results = $derived.by(() => {
    const found = {}
    for (let i = 0; i < session.messages.length; i++) {
      const parts = session.messages[i].parts || []
      for (let j = 0; j < parts.length; j++) {
        const p = parts[j]
        if (p && p.type === 'tool-result') found[p.id] = p
      }
    }
    return found
  })

  const lastUserIndex = $derived.by(() => {
    for (let i = session.messages.length - 1; i >= 0; i--) {
      if (session.messages[i].role === 'user') return i
    }
    return -1
  })

  function brief(part) {
    if (!part) return null
    if (part.error) return String(part.error)
    if (typeof part.result === 'string') return part.result.split('\n')[0].slice(0, 80)
    return 'Done'
  }

  function blocks(parts, running) {
    const out = []
    if (!Array.isArray(parts)) return out
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      if (!part) continue
      if (part.type === 'tool-call') {
        const call = {
          id: part.id || `tc-${i}`,
          toolName: String(part.toolName || 'tool').replace(/_/g, ' '),
          result: brief(results[part.id]) ?? (running ? null : 'Stopped'),
        }
        const last = out.length > 0 ? out[out.length - 1] : null
        if (last && last.type === 'tools') last.calls.push(call)
        else out.push({ key: `tools-${i}`, type: 'tools', calls: [call] })
      } else if ((part.type === 'text' || part.type === 'reasoning') && typeof part.text === 'string' && part.text.trim()) {
        out.push({
          key: `part-${i}`,
          type: part.type,
          part,
          live: running && i === parts.length - 1,
        })
      }
    }
    return out
  }

  function submit(textFromComposer) {
    const text = String(textFromComposer ?? draft).trim()
    if (!text) return
    if (session.send(text)) draft = ''
  }

  function submitQuick(cmd) {
    session.send(cmd)
  }

  function toggleConnect() {
    showConnect = !showConnect
    if (showConnect) urlInput = session.url
  }

  function handleConnectAction() {
    if (session.connected && !pairInput.trim() && urlInput.trim() === session.url) {
      session.disconnect()
      return
    }
    const isOllama = urlInput.includes(':11434') && !pairInput.trim()
    if (session.connect({
      provider: isOllama ? 'ollama' : 'server',
      url: urlInput,
      code: pairInput,
    })) {
      pairInput = ''
      showConnect = false
    }
  }
</script>

<box {width} class="relative flex flex-col h-full overflow-hidden">
  <SidebarHeader class="flex flex-row items-center justify-between gap-1.5 px-2.5 py-0 h-9 shrink-0">
    <box class="flex flex-row items-center gap-1.5 min-w-0">
      <text objectName="sidebar-right-title" class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">Turtle</text>
      <box
        objectName="agent-status-pill"
        class="flex flex-row items-center h-4 px-1.5 rounded bg-[var(--hl-layer3muted)]">
        <text class="text-[9px] font-mono text-[var(--hl-muted)]">{statusLabel}</text>
      </box>
    </box>
    <box class="flex flex-row items-center gap-1 shrink-0">
      <Button
        variant="ghost"
        objectName="agent-fullscreen"
        aria-label={stageLens === 'agent' ? 'Return to workbench' : 'Expand agent lens'}
        class="h-6 w-6 px-0 rounded"
        onclick={onExpand}>
        <icon name={stageLens === 'agent' ? 'minimize' : 'maximize'} class="w-3 h-3 text-[var(--hl-muted)]" />
      </Button>
      <Button
        variant="ghost"
        objectName="agent-connect-toggle"
        aria-label="Toggle agent connection"
        class="h-6 px-1.5 rounded"
        onclick={toggleConnect}>
        <text class="text-[10px] text-[var(--hl-muted)]">{session.connected ? 'Server' : 'Connect'}</text>
      </Button>
      <Button
        variant="ghost"
        objectName="agent-new-chat"
        aria-label="New agent chat"
        class="h-6 px-1.5 rounded"
        onclick={() => session.newChat()}>
        <text class="text-[10px] text-[var(--hl-muted)]">New</text>
      </Button>
    </box>
  </SidebarHeader>

  {#if showConnect}
    <box
      objectName="agent-connect-bar"
      class="flex flex-col gap-1.5 px-2.5 py-2 border-b border-[var(--hl-border-subtle)] bg-[var(--hl-layer3muted)] shrink-0">
      <Input
        bind:value={urlInput}
        objectName="agent-url-input"
        aria-label="Agent server URL"
        placeholder="http://127.0.0.1:4318"
        class="h-7 rounded border border-[var(--hl-border-subtle)] bg-[var(--hl-popover)] px-2 text-[11px] text-[var(--hl-fg)]" />
      <Input
        bind:value={pairInput}
        objectName="agent-pair-input"
        aria-label="Pairing code"
        placeholder="Pairing code (optional)"
        class="h-7 rounded border border-[var(--hl-border-subtle)] bg-[var(--hl-popover)] px-2 text-[11px] text-[var(--hl-fg)]"
        onkeydown={(e) => e.key === 'Enter' && handleConnectAction()} />
      <Button
        variant={session.connected ? 'secondary' : 'default'}
        objectName="agent-connect-btn"
        class="h-7 rounded px-2 w-full"
        onclick={handleConnectAction}>
        <text class={`text-[11px] font-medium ${session.connected ? 'text-[var(--hl-fg)]' : 'text-primary-foreground'}`}>
          {session.connected ? 'Disconnect' : 'Connect'}
        </text>
      </Button>
    </box>
  {/if}

  <SidebarContent class="flex flex-col flex-1 min-h-0 min-w-0 p-2 gap-2 overflow-hidden">
    <box objectName="agent-panel" class="relative flex flex-col flex-1 min-h-0 min-w-0 gap-2 overflow-hidden">
      {#if session.messages.length === 0}
        <box class="flex flex-col flex-1 min-h-0 items-center justify-center gap-2 px-2 text-center">
          <icon name={AGENT_LENS.icon} class="w-5 h-5 text-[var(--hl-accent)]"></icon>
          <text objectName="agent-panel-label" class="text-sm font-medium text-[var(--hl-fg)]">Turtle agent</text>
          <text class="text-xs text-[var(--hl-muted)]">Ask anything about your workspace.</text>
          <box class="flex flex-row flex-wrap items-center justify-center gap-1 pt-1">
            <Button
              variant="secondary"
              objectName="agent-quick-desk"
              class="h-6 px-2 rounded"
              onclick={() => submitQuick('/desk coding')}>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">/desk coding</text>
            </Button>
            <Button
              variant="secondary"
              objectName="agent-quick-status"
              class="h-6 px-2 rounded"
              onclick={() => submitQuick('/status')}>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">/status</text>
            </Button>
            <Button
              variant="secondary"
              objectName="agent-quick-undo"
              class="h-6 px-2 rounded"
              onclick={() => submitQuick('/undo')}>
              <text class="text-[10px] font-mono text-[var(--hl-fg)]">/undo</text>
            </Button>
          </box>
        </box>
      {:else}
        <MessageScroller.Provider autoScroll>
          <MessageScroller.Root class="min-h-0 flex-1" objectName="chat-scroller">
            <MessageScroller.Viewport class="px-0.5 pt-1 pb-2 select-text" objectName="chat-viewport">
              <MessageScroller.Content class="w-full gap-3">
                {#each session.messages as message, mi (message.id)}
                  <MessageScroller.Item messageId={message.id}>
                    {#if message.role === 'user'}
                      <Message.Root align="end" objectName="user-message">
                        <Message.Content>
                          <Bubble.Root
                            variant="muted"
                            align="end"
                            objectName="user-message"
                            class="w-full max-w-[92%] rounded-lg px-2.5 py-1.5">
                            <Bubble.Content>
                              <text class="text-[11px] leading-relaxed text-[var(--hl-fg)]">
                                {(message.parts || [])
                                  .filter((p) => p.type === 'text')
                                  .map((p) => p.text)
                                  .join('\n')}
                              </text>
                            </Bubble.Content>
                          </Bubble.Root>
                        </Message.Content>
                      </Message.Root>
                    {:else}
                      <Message.Root align="start" objectName="assistant-message">
                        <Message.Content class="gap-2">
                          {#each blocks(message.parts, session.busy && mi > lastUserIndex) as block (block.key)}
                            {#if block.type === 'tools'}
                              <Tools calls={block.calls} />
                            {:else if block.type === 'reasoning'}
                              <Thought text={block.part.text} live={block.live && session.status === 'streaming'} />
                            {:else}
                              <ReplyBody
                                text={block.part.text}
                                class="text-[11px] leading-snug text-[var(--hl-fg)]" />
                            {/if}
                          {/each}
                        </Message.Content>
                      </Message.Root>
                    {/if}
                  </MessageScroller.Item>
                {/each}
              </MessageScroller.Content>
            </MessageScroller.Viewport>
            <MessageScroller.Button objectName="chat-scroll-jump" class="right-2 bottom-16" />
          </MessageScroller.Root>
        </MessageScroller.Provider>
      {/if}

      {#if session.error}
        <box
          objectName="agent-error-banner"
          class="rounded border border-[var(--hl-border-subtle)] bg-[var(--hl-layer3muted)] px-2 py-1 shrink-0">
          <text class="text-[10px] text-[var(--hl-muted)]">{session.error}</text>
        </box>
      {/if}

      {#if session.pendingQuestion}
        <AgentApprovalCard
          part={session.pendingQuestion}
          onanswer={(answers) => session.answer(session.pendingQuestion.id, answers)} />
      {:else}
        <AgentPromptComposer
          bind:value={draft}
          placeholder={composerPlaceholder}
          busy={session.busy}
          {canSend}
          {stageBus}
          onsend={submit}
          oncancel={() => session.cancel()} />
      {/if}
    </box>
  </SidebarContent>
</box>