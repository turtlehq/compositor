<script>
  import { setTheme } from '#platform'
  import { Markdown } from '../../src/markdown/index.js'
  import { Chat } from './chat.svelte.js'
  import { scriptedTransport } from './scripted.js'
  import { serverTransport } from './server.js'
  import { OPENING, story } from './story.js'
  import { followEnd } from './follow.js'
  import Approval from './Approval.svelte'
  import Thought from './Thought.svelte'
  import Tools from './Tools.svelte'

  // The app has colors of its own, whatever the system's are.
  setTheme({
    system: false,
    scheme: 'light',
    colors: {
      background: '#eceee6', foreground: '#171a16', muted: '#dcdfd5', 'muted-foreground': '#5b6357',
      border: '#b9beaf', primary: '#171a16', 'primary-foreground': '#f4f5ef', blue: '#1f5fae'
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

  function brief(part) {
    if (!part) return null
    if (part.error) return part.error
    if (typeof part.result === 'string') return part.result.split('\n')[0].slice(0, 80)
    return 'Done'
  }

  // Only what follows the last question can still be running. Anything older
  // that has no end was stopped.
  let asked = $derived(chat.messages.reduce((at, message, i) => (message.role === 'user' ? i : at), -1))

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

<box class="flex h-full w-full flex-col bg-[#eceee6] pt-safe px-safe">
  {#if chat.messages.length === 0}
    <box class="flex min-h-0 flex-1 flex-col justify-end gap-5 px-5 pb-5">
      <text class="text-3xl leading-tight font-semibold text-[#171a16]">What’s going on?</text>
      {#each suggestions as suggestion, i}
        <button
          objectName={i === 0 ? 'opening' : `suggestion-${i}`}
          class="flex items-center gap-3 rounded-2xl bg-[#dcdfd5] p-4 transition-colors duration-150 hover:bg-[#d0d4c8]"
          onclick={() => chat.send(suggestion)}>
          <text class="min-w-0 flex-1 text-base text-[#171a16]">{suggestion}</text>
          <icon name="arrow-right" class="size-5 shrink-0 text-[#171a16]" />
        </button>
      {/each}
    </box>
  {:else}
    <scroll {@attach followEnd} class="flex min-h-0 flex-1 flex-col gap-5 px-5 pt-6 pb-6 select-text">
      {#each chat.messages as message, i (message.id)}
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
      <input
        class="h-12 min-w-0 flex-1 rounded-2xl bg-[#ffffff] px-4 text-base text-[#171a16] placeholder-[#5b6357]"
        placeholder={hints[chat.status] ?? 'On it…'}
        aria-label="Message"
        value={draft}
        oninput={(e) => (draft = e.target.value)}
        onkeydown={(e) => e.key === 'Enter' && send()} />
      <button
        objectName="send"
        class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#171a16] disabled:opacity-30"
        aria-label={chat.busy ? 'Stop' : 'Send'}
        disabled={!chat.busy && (!draft.trim() || !canSend)}
        onclick={() => (chat.busy ? chat.cancel() : send())}>
        <icon name={chat.busy ? 'square' : 'arrow-up'} class="size-5 text-[#f4f5ef]" />
      </button>
    </box>
  {/if}
</box>
